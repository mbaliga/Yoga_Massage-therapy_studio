import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../worker/index.ts';
import { cleanUp } from '../worker/book.ts';
import { network } from '../worker/limits.ts';
import type { Env, RequestRow } from '../worker/types.ts';
import { settings } from '../src/settings.ts';
import { assets, d1, full, ORIGIN } from './helpers.ts';

const NOW = Date.parse('2026-12-21T06:00:00Z');
const TIME = Date.parse('2026-12-23T09:00:00Z');
let n = 0;
const key = () => `test-key-${String(++n).padStart(10, '0')}`;
const ask = (more: object = {}) => ({ offer: 'yoga-private', format: 'online', start: TIME, name: 'Ana', email: 'ana@example.org', zone: 'Asia/Tokyo', key: key(), ...more });
const post = (env: Env, body: unknown, o: { path?: string; ip?: string; headers?: Record<string, string>; s?: typeof full; now?: number } = {}) =>
  handle(new Request(ORIGIN + (o.path ?? '/api/book'), {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, 'CF-Connecting-IP': o.ip ?? `10.0.0.${++n % 250}`, ...o.headers },
  }), env, o.s ?? full, o.now ?? NOW);
const get = (env: Env, path: string, s = full) => handle(new Request(ORIGIN + path), env, s, NOW);
const setup = () => { const DB = d1(); return { env: { ASSETS: assets({}), DB } as Env, DB, rows: () => DB.raw.prepare('SELECT * FROM requests ORDER BY created').all() as unknown as RequestRow[] }; };

test('a request is stored with only what was asked for', async () => {
  const { env, rows } = setup();
  const r = await post(env, ask({ name: '  Ana\n B ', note: 'hello', extra: 'ignored' }));
  assert.equal(r.status, 200);
  const [row] = rows();
  assert.equal(((await r.json()) as { ref: string }).ref, row.id.slice(0, 6).toUpperCase());
  assert.equal(row.name, 'Ana B');
  assert.equal(row.end, TIME + 36e5);
  assert.equal(row.status, 'pending');
  assert.equal(row.offer_name, 'Yoga, private class');
  assert.equal(row.delete_after, TIME + 36e5 + 90 * 864e5);
});

test('without a database it says so, and the page falls back to mail', async () => {
  const env = { ASSETS: assets({}) };
  assert.equal((await post(env, ask())).status, 503);
  assert.equal((await get(env, '/api/times?offer=yoga-private')).status, 503);
  assert.equal((await post(env, { email: 'a@example.org' }, { path: '/api/letter' })).status, 503);
});

test('bad input is refused and nothing is stored', async () => {
  const { env, rows } = setup();
  const bad = [
    { email: 'nope' }, { email: 'a@b' }, { email: 'a@b.c\nBcc: x@y.z' }, { email: 'a@example.org,b@example.org' }, { name: ' ' }, { offer: 'x' }, { offer: ['yoga-private'] },
    { format: 'phone' }, { key: 'short' }, { start: '9' }, { start: null }, { offer: 'massage-90', format: 'online' },
  ];
  for (const b of bad) assert.equal((await post(env, ask(b))).status, 400, JSON.stringify(b));
  assert.equal((await post(env, '[1]')).status, 400);
  assert.equal((await post(env, '{')).status, 400);
  assert.equal((await post(env, 'x'.repeat(9000))).status, 413);
  assert.equal((await post(env, ask(), { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await post(env, ask(), { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await get(env, '/api/book')).status, 405);
  assert.equal(rows().length, 0);
});

test('only times inside Kris’s hours can be booked', async () => {
  const { env } = setup();
  for (const start of [TIME + 60e3, Date.parse('2026-12-23T20:00:00Z'), Date.parse('2026-12-21T09:00:00Z'), Date.parse('2027-06-01T09:00:00Z')])
    assert.equal((await post(env, ask({ start }))).status, 409);
});

test('no double booking, whatever the session or the order', async () => {
  const { env, rows } = setup();
  assert.equal((await post(env, ask())).status, 200);
  assert.equal((await post(env, ask())).status, 409);
  assert.equal((await post(env, ask({ start: TIME + 30 * 60e3 }))).status, 409);
  assert.equal((await post(env, ask({ offer: 'massage-90', format: 'in-person', start: TIME - 36e5 }))).status, 409);
  assert.equal((await post(env, ask({ start: TIME + 36e5 }))).status, 200);
  assert.equal(rows().length, 2);
});

test('many people asking for one time at once: one gets it', async () => {
  const { env, rows } = setup();
  const all = await Promise.all(Array.from({ length: 20 }, (_, i) => post(env, ask({ email: `p${i}@example.org` }))));
  assert.equal(all.filter((r) => r.status === 200).length, 1);
  assert.equal(rows().length, 1);
});

test('a group class fills up to its seats', async () => {
  const { env } = setup();
  const g = { offer: 'yoga-group' };
  assert.deepEqual([(await post(env, ask(g))).status, (await post(env, ask(g))).status, (await post(env, ask(g))).status], [200, 200, 409]);
  assert.equal((await post(env, ask())).status, 409);
});

test('the gap around bookings is kept', async () => {
  const { env } = setup();
  const s = { ...full, booking: { ...full.booking, gapMinutes: 30 } };
  assert.equal((await post(env, ask(), { s })).status, 200);
  assert.equal((await post(env, ask({ start: TIME + 36e5 }), { s })).status, 409);
  assert.equal((await post(env, ask({ start: TIME + 1.5 * 36e5 }), { s })).status, 200);
});

test('pressing twice stores one request and gives one answer', async () => {
  const { env, rows } = setup();
  const same = ask();
  const [a, b] = await Promise.all([post(env, same), post(env, same)]);
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.deepEqual(await a.json(), await b.json());
  assert.equal((await post(env, same, { now: TIME })).status, 200); // a late retry still gets its answer
  assert.equal((await post(env, { ...same, start: TIME + 36e5 })).status, 409);
  assert.equal(rows().length, 1);
});

test('blocked times can’t be booked and aren’t offered', async () => {
  const { env, DB } = setup();
  DB.raw.prepare('INSERT INTO blocks VALUES (?, ?, ?, NULL)').run('b', TIME, TIME + 36e5);
  assert.equal((await post(env, ask())).status, 409);
  const { times } = (await (await get(env, '/api/times?offer=yoga-private')).json()) as { times: number[] };
  assert.ok(!times.includes(TIME) && !times.includes(TIME + 30 * 60e3) && times.includes(TIME + 36e5));
});

test('taken times aren’t offered, and the list says nothing about who took them', async () => {
  const { env } = setup();
  await post(env, ask());
  const body = await (await get(env, '/api/times?offer=massage-90')).text();
  assert.ok(!body.includes('ana') && !(JSON.parse(body).times as number[]).includes(TIME));
  assert.equal((await get(env, '/api/times?offer=nope')).status, 400);
});

test('without weekly hours people write what suits them', async () => {
  const { env, rows } = setup();
  const s = settings;
  assert.deepEqual(await (await get(env, '/api/times?offer=yoga', s)).json(), { ok: true, times: null });
  const body = ask({ offer: 'yoga', start: TIME, preferred: 'Weekday mornings' });
  assert.equal((await post(env, { ...body, preferred: ' ' }, { s })).status, 400);
  assert.equal((await post(env, body, { s })).status, 200);
  assert.equal((await post(env, { ...body, key: key(), email: 'b@example.org' }, { s })).status, 200);
  const [row] = rows();
  assert.deepEqual([row.start, row.preferred, row.delete_after], [null, 'Weekday mornings', NOW + 90 * 864e5]);
});

test('the hidden field catches programs without telling them', async () => {
  const { env, rows } = setup();
  const r = await post(env, ask({ website: 'https://spam.example' }));
  assert.equal(r.status, 200);
  assert.equal(rows().length, 0);
});

test('one visitor can’t flood the calendar, and no address is kept', async () => {
  const { env, DB } = setup();
  const codes: number[] = [];
  for (let i = 0; i < 10; i++) codes.push((await post(env, ask({ start: TIME + i * 36e5 * 24 }), { ip: '203.0.113.9' })).status);
  assert.equal(codes.filter((c) => c === 429).length, 2);
  assert.notEqual((await post(env, ask(), { ip: '203.0.113.10' })).status, 429);
  assert.notEqual((await post(env, ask(), { ip: '203.0.113.9', now: NOW + 36e5 })).status, 429);
  assert.ok(!JSON.stringify(DB.raw.prepare('SELECT * FROM rate').all()).includes('203.0.113'));
  assert.equal(network('2001:db8:1:2:3:4:5:6'), network('2001:DB8:1:2::9'));
  assert.notEqual(network('2001:db8:1:2::9'), network('2001:db8:1:3::9'));
});

test('letter: stored once, same answer every time', async () => {
  const { env, DB } = setup();
  const sub = (email: string) => post(env, { email }, { path: '/api/letter' });
  const [a, b] = [await sub('Ana@Example.org'), await sub('ana@example.org')];
  assert.deepEqual([a.status, b.status, await a.text()], [200, 200, await b.text()]);
  assert.equal((await sub('x')).status, 400);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS n FROM letter').get()!.n, 1);
});

test('old requests and counters are removed', async () => {
  const { env, DB, rows } = setup();
  await post(env, ask());
  const end = TIME + 36e5;
  await cleanUp(DB, end + 89 * 864e5);
  assert.equal(rows().length, 1);
  assert.equal(DB.raw.prepare('SELECT (SELECT COUNT(*) FROM rate) + (SELECT COUNT(*) FROM salt) AS n').get()!.n, 0);
  await cleanUp(DB, end + 90 * 864e5 + 1);
  assert.equal(rows().length, 0);
});
