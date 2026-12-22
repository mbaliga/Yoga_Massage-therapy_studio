import type { Ctx, D1, PostRow, RequestRow } from './types.ts';
import { esc, formatName, mailto, slugify } from '../src/lib/text.ts';
import { choices } from '../src/lib/slots.ts';
import { fromLocalField, when, zoneName } from '../src/lib/time.ts';
import { longDate } from '../src/lib/journal.ts';
import { picturesIn, picturesWithoutText } from '../src/lib/markdown.ts';
import { signedIn } from './auth.ts';
import { ref, restore } from './book.ts';
import { pictureType, postPage } from './journal.ts';
import { json, newId, readBody, SAFE_HEADERS, sameOrigin, text } from './http.ts';
import { WRITE_SCRIPT } from './write-script.ts';
import { STYLE } from './style.ts';

// Kris's side of the site: /admin. Plain pages and forms, made for a phone.

const NAV = [['/admin', 'Requests'], ['/admin/times', 'Time off'], ['/admin/journal', 'Journal'], ['/admin/letter', 'Letter']];

function page(c: Ctx, title: string, body: string, o: { status?: number; script?: string } = {}): Response {
  const nonce = newId();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · ${esc(c.settings.name)}</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><style nonce="${nonce}">${STYLE}</style></head><body><header><nav aria-label="Main">${NAV.map(
    ([href, label]) => `<a href="${href}"${c.url.pathname === href || (href !== '/admin' && c.url.pathname.startsWith(href + '/')) ? ' aria-current="page"' : ''}>${label}</a>`,
  ).join('')}</nav></header><main><h1>${esc(title)}</h1>${body}</main><footer><a href="/">The site</a> <a href="/cdn-cgi/access/logout">Sign out</a></footer>${
    o.script ? `<script nonce="${nonce}">${o.script}</script>` : ''
  }</body></html>`;
  return new Response(html, {
    status: o.status ?? 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...SAFE_HEADERS,
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    },
  });
}

const go = (path: string) => new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });
const button = (action: string, label: string, cls = '') => `<button name="action" value="${action}"${cls ? ` class="${cls}"` : ''}>${label}</button>`;

export async function admin(c: Ctx): Promise<Response> {
  if (!(await signedIn(c.request, c.env, c.now))) return text('This page is only for Kris. Sign in first.', 403);
  if (c.request.method === 'POST' && !sameOrigin(c.request, c.url)) return text('Please use the form on the page itself.', 403);
  if (!['GET', 'HEAD', 'POST'].includes(c.request.method)) return text('Method not allowed', 405);
  const db = c.env.DB;
  if (!db) return page(c, 'Not connected yet', '<p>The database isn’t connected, so there is nothing to show. The steps are in docs/LAUNCH.md.</p>', { status: 503 });

  const [, , area = '', id = '', extra = ''] = c.url.pathname.split('/');
  const post = c.request.method === 'POST';
  if (area === '') return requests(c, db);
  if (area === 'requests' && id && post) return changeRequest(c, db, id);
  if (area === 'times') return post ? changeTimes(c, db) : timeOff(c, db);
  if (area === 'letter') return post ? changeLetter(c, db) : letter(c, db);
  if (area === 'media' && post) return addPicture(c);
  if (area === 'journal') {
    if (!id) return journal(c, db);
    if (post) return savePost(c, db, id);
    return writePage(c, db, id, extra === 'preview');
  }
  return page(c, 'Nothing here', '<p><a href="/admin">Back to requests</a></p>', { status: 404 });
}

// ---- Requests

function letterTo(c: Ctx, r: RequestRow): string {
  const mine = c.settings.place.timezone;
  const theirs = r.zone ?? mine;
  const time = r.start === null ? '' : ` on ${when(r.start, theirs)} (${zoneName(theirs)})`;
  const what = `${r.offer_name}, ${formatName(r.format).toLowerCase()}`;
  const [subject, body] = {
    pending: [`Your request: ${r.offer_name}`, `Thank you for asking about ${what}${time}.`],
    confirmed: [`Confirmed: ${r.offer_name}`, `Your session is confirmed: ${what}${time}.`],
    declined: [`Your request: ${r.offer_name}`, `Thank you for asking about ${what}${time}. I'm sorry, I can't do that one. Would another time suit you?`],
    cancelled: [`Cancelled: ${r.offer_name}`, `I'm sorry, I have to cancel ${what}${time}. Would another time suit you?`],
  }[r.status];
  return mailto(r.email, subject, `Hello ${r.name},\n\n${body}\n\nKris`);
}

const STATUS = { pending: '○ Waiting', confirmed: '● Confirmed', declined: '– Declined', cancelled: '– Cancelled' };

function requestItem(c: Ctx, r: RequestRow, fresh: boolean): string {
  const tz = c.settings.place.timezone;
  const actions = { pending: button('confirm', 'Confirm', 'main') + button('decline', 'Decline'), confirmed: button('cancel', 'Cancel it'), declined: button('restore', 'Put it back'), cancelled: button('restore', 'Put it back') }[r.status];
  return `<li id="r-${r.id}"${fresh ? ' class="fresh"' : ''}><h3>${r.start === null ? 'No time picked' : esc(when(r.start, tz))}</h3>
<p>${esc(r.name)} · ${esc(r.offer_name)} · ${formatName(r.format)}</p>
${r.preferred ? `<p class="said"><span>When</span> ${esc(r.preferred).replace(/\n/g, '<br>')}</p>` : ''}${r.note ? `<p class="said"><span>Note</span> ${esc(r.note).replace(/\n/g, '<br>')}</p>` : ''}
<p class="small">${STATUS[r.status]} · ${esc(r.email)}${r.zone && r.zone !== tz ? ` · lives by ${esc(zoneName(r.zone))}` : ''} · ${ref(r.id)}</p>
<div class="row"><a class="act${fresh ? ' main' : ''}" href="${esc(letterTo(c, r))}">Write to them</a><form method="post" action="/admin/requests/${r.id}">${actions}</form>
<details><summary>Delete</summary><form method="post" action="/admin/requests/${r.id}"><p class="small">Otherwise it is deleted by itself on ${longDate(new Date(r.delete_after).toISOString())}.</p>${button('delete', 'Yes, delete for good')}</form></details></div></li>`;
}

async function requests(c: Ctx, db: D1): Promise<Response> {
  const all = (await db.prepare('SELECT * FROM requests WHERE delete_after >= ?1 ORDER BY COALESCE(start, created), created').bind(c.now).all<RequestRow>()).results;
  const changed = c.url.searchParams.get('changed');
  const ended = (r: RequestRow) => r.end !== null && r.end < c.now;
  const show = (list: RequestRow[]) => `<ul class="list">${list.map((r) => requestItem(c, r, r.id === changed)).join('')}</ul>`;
  const waiting = all.filter((r) => r.status === 'pending' && !ended(r));
  const coming = all.filter((r) => r.status === 'confirmed' && !ended(r));
  const rest = all.filter((r) => !waiting.includes(r) && !coming.includes(r)).reverse();
  const now = all.find((r) => r.id === changed);
  const note = c.url.searchParams.get('problem') === 'taken'
    ? '<p class="say" role="status">That time has been taken by someone else since, so it can’t be put back.</p>'
    : now ? `<p class="say" role="status">${STATUS[now.status]}. Nothing has been sent yet: <a href="${esc(letterTo(c, now))}">write to ${esc(now.name)}</a>.</p>` : '';
  return page(c, 'Requests', `${note}<h2>Waiting for you</h2>${waiting.length ? show(waiting) : '<p class="mute">Nobody is waiting.</p>'}
<h2>Confirmed</h2>${coming.length ? show(coming) : '<p class="mute">Nothing coming up.</p>'}
${rest.length ? `<details${rest.some((r) => r.id === changed) ? ' open' : ''}><summary>Past, declined and cancelled (${rest.length})</summary>${show(rest)}</details>` : ''}
<p class="small">Times are in ${esc(zoneName(c.settings.place.timezone))}. The site doesn’t send mail or alerts, so look here for new requests.</p>`);
}

async function changeRequest(c: Ctx, db: D1, id: string): Promise<Response> {
  const action = String((await form(c)).get('action'));
  const r = await db.prepare('SELECT * FROM requests WHERE id = ?1').bind(id).first<RequestRow>();
  if (!r) return go('/admin');
  if (action === 'delete') {
    await db.prepare('DELETE FROM requests WHERE id = ?1').bind(id).run();
    return go('/admin');
  }
  if (action === 'restore') {
    const seats = choices(c.settings.services).find((x) => x.id === r.offer)?.seats ?? 1;
    const back = await restore(db, r, seats, c.settings.booking.gapMinutes);
    return go(back ? `/admin?changed=${id}` : '/admin?problem=taken');
  }
  const step = { confirm: ['pending', 'confirmed'], decline: ['pending', 'declined'], cancel: ['confirmed', 'cancelled'] }[action];
  if (step) await db.prepare('UPDATE requests SET status = ?3 WHERE id = ?1 AND status = ?2').bind(id, ...step).run();
  return go(`/admin?changed=${id}`);
}

const form = (c: Ctx) => c.request.formData();

// ---- Time off

async function timeOff(c: Ctx, db: D1): Promise<Response> {
  const tz = c.settings.place.timezone;
  const rows = (await db.prepare('SELECT * FROM blocks WHERE "end" >= ?1 ORDER BY start').bind(c.now).all<{ id: string; start: number; end: number; note: string | null }>()).results;
  const wrong = c.url.searchParams.has('wrong');
  return page(c, 'Time off', `${wrong ? '<p class="say" role="alert">Please give a start and an end, with the end after the start.</p>' : ''}
<p class="mute">Nobody can book during these times. Bookings you already have stay as they are.</p>
<form method="post" class="fields"><label>From<input type="datetime-local" name="from" required></label><label>Until<input type="datetime-local" name="until" required></label><label class="full">For yourself <span class="mute">(optional)</span><input name="note" maxlength="80"></label>${button('add', 'Take this time off', 'main')}</form>
${rows.length ? `<ul class="list">${rows.map((b) => `<li><h3>${esc(when(b.start, tz))}</h3><p>until ${esc(when(b.end, tz))}${b.note ? ` · ${esc(b.note)}` : ''}</p><form method="post"><input type="hidden" name="id" value="${b.id}">${button('remove', 'Open it again')}</form></li>`).join('')}</ul>` : ''}
<p class="small">Times are in ${esc(zoneName(tz))}.${c.settings.hours ? '' : ' Weekly hours aren’t set, so people write when it suits them instead of picking a time.'}</p>`);
}

async function changeTimes(c: Ctx, db: D1): Promise<Response> {
  const f = await form(c);
  if (f.get('action') === 'remove') {
    await db.prepare('DELETE FROM blocks WHERE id = ?1').bind(String(f.get('id'))).run();
    return go('/admin/times');
  }
  const tz = c.settings.place.timezone;
  const from = fromLocalField(tz, String(f.get('from')));
  const until = fromLocalField(tz, String(f.get('until')));
  if (from === null || until === null || until <= from) return go('/admin/times?wrong');
  await db.prepare('INSERT INTO blocks (id, start, "end", note) VALUES (?1, ?2, ?3, ?4)').bind(newId(), from, until, String(f.get('note') ?? '').trim().slice(0, 80) || null).run();
  return go('/admin/times');
}

// ---- Letter

async function letter(c: Ctx, db: D1): Promise<Response> {
  const rows = (await db.prepare('SELECT * FROM letter ORDER BY created DESC').bind().all<{ email: string; created: number }>()).results;
  const everyone = rows.map((r) => r.email).join(', ');
  return page(c, 'Letter', rows.length
    ? `<p class="mute">${rows.length === 1 ? 'One person' : `${rows.length} people`} asked for the letter.</p>
<label>All addresses, to paste into Bcc<textarea readonly rows="4">${esc(everyone)}</textarea></label>
<p class="small">Always use Bcc, so people don’t see each other’s address. Nobody has checked that an address belongs to the person who typed it, so say in each letter how to stop it, and remove anyone who asks.</p>
<ul class="list">${rows.map((r) => `<li class="line"><span>${esc(r.email)}</span><span class="mute">${longDate(new Date(r.created).toISOString())}</span><form method="post"><input type="hidden" name="email" value="${esc(r.email)}">${button('remove', 'Remove')}</form></li>`).join('')}</ul>`
    : '<p class="mute">Nobody has asked for the letter yet.</p>');
}

async function changeLetter(c: Ctx, db: D1): Promise<Response> {
  const f = await form(c);
  if (f.get('action') === 'remove') await db.prepare('DELETE FROM letter WHERE email = ?1').bind(String(f.get('email'))).run();
  return go('/admin/letter');
}

// ---- Journal

async function journal(c: Ctx, db: D1): Promise<Response> {
  const rows = (await db.prepare(`SELECT * FROM posts ORDER BY status = 'published', COALESCE(published, updated) DESC`).bind().all<PostRow>()).results;
  return page(c, 'Journal', `<p><a class="act main" href="/admin/journal/new">Write something</a></p>${rows.length
    ? `<ul class="list">${rows.map((p) => `<li><h3><a href="/admin/journal/${p.id}">${esc(p.title)}</a></h3><p class="small">${p.status === 'published' ? `● On the site since ${longDate(new Date(p.published!).toISOString())}` : '○ Draft, only you can see it'}</p></li>`).join('')}</ul>`
    : '<p class="mute">Nothing written yet.</p>'}`);
}

const PROBLEMS: Record<string, string> = {
  empty: 'It needs a title and some text first.',
  alt: 'Every picture needs a few words saying what it shows, between the square brackets. People who can’t see the picture hear them.',
};

async function writePage(c: Ctx, db: D1, id: string, preview: boolean): Promise<Response> {
  const isNew = id === 'new';
  const p = isNew ? null : await db.prepare('SELECT * FROM posts WHERE id = ?1').bind(id).first<PostRow>();
  if (!isNew && !p) return page(c, 'Not found', '<p><a href="/admin/journal">Back to the journal</a></p>', { status: 404 });
  if (p && preview) return postPage(c, p, true);
  const q = c.url.searchParams;
  const live = p?.status === 'published';
  const problem = PROBLEMS[q.get('problem') ?? ''];
  const say = problem ? `<p class="say" role="alert">${problem} It is saved as a draft, so it isn’t on the site.</p>`
    : q.has('saved') ? `<p class="say" role="status">${live ? `On the site: <a href="/journal/${esc(p!.slug)}">see it there</a>.` : 'Saved as a draft.'}</p>` : '';
  const pictures = c.env.MEDIA
    ? `<fieldset id="pics"><legend>Add a picture</legend><input type="file" id="pic" accept="image/*" aria-label="Choose a picture"><label>What does it show?<input id="alt" maxlength="200"></label><button type="button" id="add">Put it in the text</button><p id="pic-say" class="small" role="status"></p></fieldset>`
    : '<p class="small">Pictures can be added once picture storage is connected (docs/LAUNCH.md).</p>';
  return page(c, p ? 'Edit' : 'Write', `${say}<div id="lost" hidden><p class="say">There is text here that wasn’t saved. <button type="button" id="bring">Bring it back</button></p></div>
<form method="post" action="/admin/journal/${p?.id ?? 'new'}" id="write" data-id="${p?.id ?? 'new'}"${q.has('saved') || (p && problem) ? ' data-saved' : ''}>
<label>Title<input name="title" maxlength="120" value="${esc(p?.title ?? '')}"></label>
<label>Text<textarea name="body" rows="14">${esc(p?.body ?? '')}</textarea></label>
<details><summary>How to make bold, links and lists</summary><p class="small">An empty line starts a new paragraph. **bold** and *italic*. [the words](https://address) makes a link. Start lines with “- ” for a list, or “## ” for a heading.</p></details>
${pictures}
<label>Tags <span class="mute">(optional, with commas)</span><input name="tags" maxlength="150" value="${esc(p ? JSON.parse(p.tags).join(', ') : '')}"></label>
<div class="row">${live ? button('publish', 'Save changes', 'main') + button('unpublish', 'Take off the site') : button('publish', 'Put on the site', 'main') + button('save', 'Save as draft')}${p ? `<a class="act" href="/admin/journal/${p.id}/preview">Look at it</a>` : ''}</div>
</form>
${p ? `<details><summary>Delete</summary><form method="post" action="/admin/journal/${p.id}"><p class="small">The text and its pictures can’t be brought back.</p>${button('delete', 'Yes, delete for good')}</form></details>` : ''}`, { script: WRITE_SCRIPT });
}

async function freeSlug(c: Ctx, db: D1, title: string, id: string): Promise<string> {
  const base = slugify(title) || `entry-${new Date(c.now).toISOString().slice(0, 10)}`;
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (slug === 'post-shell' || slug === 'index') continue;
    if (await db.prepare('SELECT 1 AS x FROM posts WHERE slug = ?1 AND id <> ?2').bind(slug, id).first()) continue;
    if ((await c.env.ASSETS.fetch(new Request(new URL(`/journal/${slug}`, c.url)))).ok) continue; // built from a Markdown file
    return slug;
  }
  return `${base}-${id.slice(0, 6)}`;
}

async function savePost(c: Ctx, db: D1, pathId: string): Promise<Response> {
  const f = await form(c);
  const action = String(f.get('action') ?? 'save');
  const old = pathId === 'new' ? null : await db.prepare('SELECT * FROM posts WHERE id = ?1').bind(pathId).first<PostRow>();
  if (pathId !== 'new' && !old) return go('/admin/journal');
  if (action === 'delete' && old) {
    const others = (await db.prepare('SELECT body FROM posts WHERE id <> ?1').bind(old.id).all<{ body: string }>()).results.flatMap((p) => picturesIn(p.body));
    const mine = picturesIn(old.body).filter((k) => !others.includes(k));
    await db.prepare('DELETE FROM posts WHERE id = ?1').bind(old.id).run();
    if (mine.length) await c.env.MEDIA?.delete(mine);
    return go('/admin/journal');
  }

  const title = String(f.get('title') ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const body = String(f.get('body') ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 40000);
  const tags = [...new Set(String(f.get('tags') ?? '').split(',').map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 24)).filter(Boolean))].slice(0, 6);
  if (!title && !body && !old) return go('/admin/journal/new?problem=empty');
  const problem = !title || !body ? 'empty' : picturesWithoutText(body) ? 'alt' : '';
  // A post that is on the site never changes into something incomplete: it goes back to a draft instead.
  const status = (action === 'publish' && !problem) ? 'published' : 'draft';
  const id = old?.id ?? newId();
  const slug = old?.published ? old.slug : await freeSlug(c, db, title || 'entry', id);
  const published = status === 'published' ? (old?.published ?? c.now) : (old?.published ?? null);
  await db
    .prepare(`INSERT INTO posts (id, slug, title, body, tags, status, created, updated, published) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?8)
      ON CONFLICT (id) DO UPDATE SET slug = ?2, title = ?3, body = ?4, tags = ?5, status = ?6, updated = ?7, published = ?8`)
    .bind(id, slug, title || 'Untitled', body, JSON.stringify(tags), status, c.now, published)
    .run();
  return go(`/admin/journal/${id}?${action === 'publish' && problem ? `problem=${problem}` : 'saved'}`);
}

/** The write page sends pictures already made small, one at a time. */
async function addPicture(c: Ctx): Promise<Response> {
  if (!c.env.MEDIA) return json({ ok: false, say: 'Picture storage isn’t connected yet.' }, 503);
  const data = await readBody(c.request, 4 * 1024 * 1024);
  if (!data) return json({ ok: false, say: 'That picture is too large.' }, 413);
  const type = pictureType(data);
  if (!type) return json({ ok: false, say: 'That file isn’t a JPEG, PNG or WebP picture.' }, 415);
  const key = `${newId()}.${type}`;
  await c.env.MEDIA.put(key, data.buffer as ArrayBuffer, { httpMetadata: { contentType: type === 'jpg' ? 'image/jpeg' : `image/${type}` } });
  return json({ ok: true, src: `/media/${key}` });
}
