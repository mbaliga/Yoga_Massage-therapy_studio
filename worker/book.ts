import type { Ctx, D1, RequestRow } from './types.ts';
import { choiceName, choices, freeTimes, openTimes, type Choice, type Taken } from '../src/lib/slots.ts';
import { validZone } from '../src/lib/time.ts';
import { json, newId, readBody, sameOrigin } from './http.ts';
import { allowed } from './limits.ts';

const NOT_SET_UP = { ok: false, reason: 'not-set-up' };
const ACTIVE = `('pending', 'confirmed')`;

const times = (c: Ctx, choice: Choice) =>
  openTimes({ hours: c.settings.hours, timezone: c.settings.place.timezone, booking: c.settings.booking }, choice.minutes, c.now);

export async function taken(db: D1, from: number, to: number): Promise<Taken[]> {
  const [a, b] = await db.batch([
    db.prepare(`SELECT start, "end", offer, format FROM requests WHERE status IN ${ACTIVE} AND start < ?2 AND "end" > ?1`).bind(from, to),
    db.prepare(`SELECT start, "end", NULL AS offer, NULL AS format FROM blocks WHERE start < ?2 AND "end" > ?1`).bind(from, to),
  ]);
  return [...(a.results as Taken[]), ...(b.results as Taken[])];
}

/** GET /api/times?offer=…&format=…  Free start times, or null when Kris has no fixed hours. */
export async function getTimes(c: Ctx): Promise<Response> {
  if (!c.env.DB) return json(NOT_SET_UP, 503);
  const choice = choices(c.settings.services).find((x) => x.id === c.url.searchParams.get('offer'));
  if (!choice) return json({ ok: false, reason: 'offer' }, 400);
  if (!c.settings.hours || !choice.minutes) return json({ ok: true, times: null });
  const format = c.url.searchParams.get('format') ?? undefined;
  const all = times(c, choice);
  const day = 864e5;
  const busy = all.length ? await taken(c.env.DB, all[0] - day, all[all.length - 1] + 2 * day) : [];
  return json({ ok: true, times: freeTimes(all, choice, busy, c.settings.booking.gapMinutes, format) });
}

const oneLine = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
const lines = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
export const validEmail = (v: string) => v.length <= 254 && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:".]+(\.[^\s@<>()[\]\\,;:".]+)+$/.test(v);

async function readJson(c: Ctx): Promise<Record<string, unknown> | Response> {
  if (!sameOrigin(c.request, c.url)) return json({ ok: false, reason: 'origin' }, 403);
  if (!(c.request.headers.get('Content-Type') ?? '').startsWith('application/json')) return json({ ok: false, reason: 'type' }, 415);
  const raw = await readBody(c.request, 8192);
  if (!raw) return json({ ok: false, reason: 'size' }, 413);
  try {
    const data = JSON.parse(new TextDecoder().decode(raw));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* fall through */ }
  return json({ ok: false, reason: 'json' }, 400);
}

/** The condition that keeps two people out of one time. It runs inside the write itself, so there is no gap to race through. */
const FREE = `(
  ?1 IS NULL OR (
    NOT EXISTS (SELECT 1 FROM blocks WHERE start < ?2 AND "end" > ?1)
    AND NOT EXISTS (
      SELECT 1 FROM requests r WHERE r.id <> ?7 AND r.status IN ${ACTIVE} AND r.start < ?2 + ?3 AND r."end" + ?3 > ?1
      AND NOT (?6 > 1 AND r.offer = ?4 AND r.format = ?5 AND r.start = ?1)
    )
    AND (SELECT COUNT(*) FROM requests r WHERE r.id <> ?7 AND r.status IN ${ACTIVE} AND r.offer = ?4 AND r.format = ?5 AND r.start = ?1) < ?6
  )
)`;

/** POST /api/book */
export async function postBook(c: Ctx): Promise<Response> {
  const db = c.env.DB;
  if (!db) return json(NOT_SET_UP, 503);
  const data = await readJson(c);
  if (data instanceof Response) return data;
  // A field people can't see. Programs fill it in; they get the usual answer and nothing is stored.
  if (oneLine(data.website, 200)) return json({ ok: true, ref: newId().slice(0, 6).toUpperCase() });

  const s = c.settings;
  const choice = choices(s.services).find((x) => x.id === data.offer);
  const format = data.format === 'online' || data.format === 'in-person' ? data.format : null;
  const name = oneLine(data.name, 80);
  const email = oneLine(data.email, 300);
  const note = lines(data.note, 1000) || null;
  const idem = typeof data.key === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(data.key) ? data.key : null;
  const zone = typeof data.zone === 'string' && data.zone.length < 64 && validZone(data.zone) ? data.zone : null;

  const wrong: string[] = [];
  if (!choice) wrong.push('offer');
  if (!format || (choice && !choice.formats.includes(format))) wrong.push('format');
  if (!name) wrong.push('name');
  if (!validEmail(email)) wrong.push('email');
  if (!idem) wrong.push('key');

  let start: number | null = null;
  let end: number | null = null;
  let preferred: string | null = null;
  if (choice) {
    if (s.hours && choice.minutes) {
      start = typeof data.start === 'number' && Number.isInteger(data.start) ? data.start : null;
      if (start === null) wrong.push('start');
      else end = start + choice.minutes * 6e4;
    } else {
      preferred = lines(data.preferred, 400) || null;
      if (!preferred) wrong.push('preferred');
    }
  }
  if (wrong.length || !choice || !format || !idem) return json({ ok: false, reason: 'fields', fields: wrong }, 400);

  // The same press twice: answer as the first time. This comes before the limit and the clock, so a retry always gets its answer.
  const same = (r: RequestRow) => r.offer === choice.id && r.start === start && r.format === format && r.email === email;
  const earlier = await db.prepare('SELECT * FROM requests WHERE idem = ?1').bind(idem).first<RequestRow>();
  if (earlier) return same(earlier) ? json({ ok: true, ref: ref(earlier.id) }) : json({ ok: false, reason: 'key' }, 409);

  if (!(await allowed(db, 'book', c.request.headers.get('CF-Connecting-IP') ?? '', 8, c.now))) return json({ ok: false, reason: 'busy' }, 429);
  if (start !== null && !times(c, choice).includes(start)) return json({ ok: false, reason: 'taken' }, 409);

  const id = newId();
  const saved = await db
    .prepare(
      `INSERT INTO requests (id, idem, created, offer, offer_name, format, start, "end", preferred, name, email, note, zone, delete_after)
       SELECT ?7, ?8, ?9, ?4, ?10, ?5, ?1, ?2, ?11, ?12, ?13, ?14, ?15, ?16 WHERE ${FREE}
       ON CONFLICT (idem) DO NOTHING`,
    )
    .bind(start, end, s.booking.gapMinutes * 6e4, choice.id, format, choice.seats, id, idem, c.now, choiceName(choice), preferred, name, email, note, zone,
      (end ?? c.now) + s.keepDays * 864e5)
    .run();
  if (saved.meta.changes) return json({ ok: true, ref: ref(id) });
  const twin = await db.prepare('SELECT * FROM requests WHERE idem = ?1').bind(idem).first<RequestRow>();
  return twin && same(twin) ? json({ ok: true, ref: ref(twin.id) }) : json({ ok: false, reason: 'taken' }, 409);
}

export const ref = (id: string) => id.slice(0, 6).toUpperCase();

/** Put a declined or cancelled request back, only if its time is still free. */
export async function restore(db: D1, r: RequestRow, seats: number, gapMinutes: number): Promise<boolean> {
  const done = await db
    .prepare(`UPDATE requests SET status = 'pending' WHERE id = ?7 AND status IN ('declined', 'cancelled') AND ${FREE}`)
    .bind(r.start, r.end, gapMinutes * 6e4, r.offer, r.format, seats, r.id)
    .run();
  return done.meta.changes > 0;
}

/** POST /api/letter */
export async function postLetter(c: Ctx): Promise<Response> {
  if (!c.env.DB) return json(NOT_SET_UP, 503);
  const data = await readJson(c);
  if (data instanceof Response) return data;
  if (oneLine(data.website, 200)) return json({ ok: true });
  const email = oneLine(data.email, 300).toLowerCase();
  if (!validEmail(email)) return json({ ok: false, reason: 'fields', fields: ['email'] }, 400);
  if (!(await allowed(c.env.DB, 'letter', c.request.headers.get('CF-Connecting-IP') ?? '', 8, c.now))) return json({ ok: false, reason: 'busy' }, 429);
  // The answer is the same whether the address was already there, so nobody can use this to check who signed up.
  await c.env.DB.prepare('INSERT INTO letter (email, created) VALUES (?1, ?2) ON CONFLICT (email) DO NOTHING').bind(email, c.now).run();
  return json({ ok: true });
}

/** Runs every night: removes what the privacy page says is removed. */
export async function cleanUp(db: D1, now: number): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM requests WHERE delete_after < ?1').bind(now),
    db.prepare('DELETE FROM blocks WHERE "end" < ?1').bind(now - 30 * 864e5),
    db.prepare('DELETE FROM rate WHERE expires < ?1').bind(now),
    db.prepare('DELETE FROM salt WHERE day < ?1').bind(new Date(now).toISOString().slice(0, 10)),
  ]);
}
