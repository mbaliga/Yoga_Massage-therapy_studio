import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { forgetKeys, signedIn } from '../worker/auth.ts';
import { handle } from '../worker/index.ts';
import type { Env } from '../worker/types.ts';
import { access, assets, d1, full, ORIGIN, r2, TEAM } from './helpers.ts';

const NOW = Date.parse('2026-12-21T06:00:00Z');
const AUD = 'aud-of-the-admin';
const claims = (more: object = {}) => ({ iss: TEAM, aud: [AUD], email: 'kris@example.org', exp: NOW / 1000 + 600, nbf: NOW / 1000 - 5, ...more });
const { sign, keys } = await access();
const load = async () => keys;
const realFetch = globalThis.fetch;
beforeEach(() => { forgetKeys(); globalThis.fetch = realFetch; });

const req = (token: string | null, name = 'Cf-Access-Jwt-Assertion') => new Request(`${ORIGIN}/admin`, { headers: token ? { [name]: token } : {} });
const conf = { ACCESS_TEAM: TEAM, ACCESS_AUD: AUD } as Env;

test('a token signed by Access lets Kris in', async () => {
  assert.equal(await signedIn(req(await sign(claims())), conf, NOW, load), 'kris@example.org');
  assert.equal(await signedIn(req(await sign(claims({ aud: AUD }))), { ...conf, ACCESS_TEAM: TEAM + '/' }, NOW, load), 'kris@example.org');
});

test('everything else stays out', async () => {
  const no = async (t: string | null, env = conf, r = req(t)) => assert.equal(await signedIn(r, env, NOW, load), null);
  const good = await sign(claims());
  await no(null);
  await no(good, {} as Env);
  await no(good, { ACCESS_TEAM: TEAM } as Env);
  await no(good, { ACCESS_AUD: AUD } as Env);
  await no(good, { ...conf, ACCESS_TEAM: 'https://evil.example' });
  await no(good, conf, req(good, 'Cf-Access-Authenticated-User-Email'));
  for (const c of [{ aud: ['other'] }, { iss: 'https://other.cloudflareaccess.com' }, { exp: NOW / 1000 - 60 }, { exp: undefined }, { nbf: NOW / 1000 + 90 }, { email: undefined }]) await no(await sign(claims(c)));
  await no(await sign(claims(), { alg: 'none', kid: 'k1' }));
  await no(await sign(claims(), { alg: 'HS256', kid: 'k1' }));
  await no(await sign(claims(), { alg: 'RS256', kid: 'k2' }));
  const [h, , s] = good.split('.');
  await no(`${h}.${Buffer.from(JSON.stringify(claims({ email: 'x@example.org' }))).toString('base64url')}.${s}`);
  await no(`${h}.${good.split('.')[1]}.`);
  await no('a.b.c');
  await no(await (await access()).sign(claims())); // another key with the same name
});

test('keys are fetched once, and a made-up key can’t cause a flood of fetches', async () => {
  let n = 0;
  const counted = async () => { n++; return keys; };
  const good = await sign(claims());
  const odd = await sign(claims(), { alg: 'RS256', kid: 'zz' });
  for (const t of [good, good, odd, odd, odd]) await signedIn(req(t), conf, NOW, counted);
  assert.equal(n, 1);
  assert.equal(await signedIn(req(good), conf, NOW + 2 * 60e3, async () => { throw new Error('down'); }), 'kris@example.org');
});

// ---- the pages, with a real token

async function setup() {
  globalThis.fetch = (async (u: string) => { assert.equal(u, `${TEAM}/cdn-cgi/access/certs`); return Response.json(keys); }) as typeof fetch;
  const DB = d1();
  const MEDIA = r2();
  const env: Env = { ASSETS: assets({ '/404': 'lost', '/journal/post-shell': '<title>[[post:title]]</title><main>[[post:body]]</main>', '/journal/built': 'built' }), DB, MEDIA, ACCESS_TEAM: TEAM, ACCESS_AUD: AUD };
  const token = await sign(claims());
  const get = async (path: string) => handle(new Request(ORIGIN + path, { headers: { 'Cf-Access-Jwt-Assertion': token } }), env, full, NOW);
  const post = (path: string, fields: Record<string, string>, headers: Record<string, string> = {}) =>
    handle(new Request(ORIGIN + path, { method: 'POST', body: new URLSearchParams(fields), headers: { Origin: ORIGIN, 'Cf-Access-Jwt-Assertion': token, ...headers } }), env, full, NOW);
  const book = async (more: object = {}, i = 0) => {
    const r = await handle(new Request(`${ORIGIN}/api/book`, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ offer: 'yoga-private', format: 'online', start: Date.parse('2026-12-23T09:00:00Z'), name: 'Ana <b>', email: 'ana@example.org', note: '<script>x</script>', zone: 'Asia/Tokyo', key: `key-for-admin-tests-${i}`, ...more }) }), env, full, NOW);
    assert.equal(r.status, 200);
    return DB.raw.prepare('SELECT id FROM requests WHERE idem = ?').get(`key-for-admin-tests-${i}`)!.id as string;
  };
  const status = (id: string) => DB.raw.prepare('SELECT status FROM requests WHERE id = ?').get(id)?.status;
  return { env, DB, MEDIA, get, post, book, status, token };
}

test('nobody reaches any admin path without signing in', async () => {
  const { env } = await setup();
  for (const [path, method] of [['/admin', 'GET'], ['/admin/', 'GET'], ['/admin/letter', 'GET'], ['/admin/journal/new', 'GET'], ['/admin/media', 'POST'], ['/admin/requests/x', 'POST'], ['/admin/nothing', 'GET']])
    assert.equal((await handle(new Request(ORIGIN + path, { method, headers: { Origin: ORIGIN } }), env, full, NOW)).status, 403, path);
});

test('a form on another site can’t act as Kris', async () => {
  const { post, book, status } = await setup();
  const id = await book();
  assert.equal((await post(`/admin/requests/${id}`, { action: 'confirm' }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal(status(id), 'pending');
});

test('requests: seen, confirmed, written to, declined, put back, deleted', async () => {
  const { get, post, book, status } = await setup();
  const id = await book();
  let html = await (await get('/admin')).text();
  assert.ok(html.includes('Ana &lt;b&gt;') && html.includes('&lt;script&gt;x') && !html.includes('<script>x'));
  assert.ok(html.includes('Wednesday 23 December, 09:00'));

  const r = await post(`/admin/requests/${id}`, { action: 'confirm' });
  assert.deepEqual([r.status, r.headers.get('Location'), status(id)], [303, `/admin?changed=${id}`, 'confirmed']);
  html = await (await get(`/admin?changed=${id}`)).text();
  const mail = decodeURIComponent(/href="(mailto:[^"]+)"/.exec(html)![1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"));
  assert.ok(mail.startsWith('mailto:ana@example.org?subject=Confirmed: Yoga, private class&body=Hello Ana <b>,\r\n'), mail);
  assert.ok(mail.includes('Wednesday 23 December, 18:00 (Tokyo time)'), mail);

  await post(`/admin/requests/${id}`, { action: 'decline' });
  assert.equal(status(id), 'confirmed'); // only a waiting request can be declined
  await post(`/admin/requests/${id}`, { action: 'cancel' });
  assert.equal(status(id), 'cancelled');
  const other = await book({ email: 'b@example.org' }, 1); // the time is free again
  assert.equal((await post(`/admin/requests/${id}`, { action: 'restore' })).headers.get('Location'), '/admin?problem=taken');
  await post(`/admin/requests/${other}`, { action: 'decline' });
  await post(`/admin/requests/${id}`, { action: 'restore' });
  assert.equal(status(id), 'pending');
  await post(`/admin/requests/${id}`, { action: 'delete' });
  assert.equal(status(id), undefined);
});

test('time off is read in Kris’s time zone and can be opened again', async () => {
  const { DB, get, post } = await setup();
  await post('/admin/times', { action: 'add', from: '2027-07-01T09:00', until: '2027-07-02T18:00', note: 'Away' });
  const row = DB.raw.prepare('SELECT * FROM blocks').get()!;
  assert.equal(row.start, Date.parse('2027-07-01T08:00:00Z'));
  assert.ok((await (await get('/admin/times')).text()).includes('Away'));
  assert.equal((await post('/admin/times', { action: 'add', from: '2027-07-02T09:00', until: '2027-07-01T09:00' })).headers.get('Location'), '/admin/times?wrong');
  await post('/admin/times', { action: 'remove', id: String(row.id) });
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS n FROM blocks').get()!.n, 0);
});

test('the letter list', async () => {
  const { DB, get, post } = await setup();
  DB.raw.exec(`INSERT INTO letter VALUES ('a@example.org', ${NOW}), ('b@example.org', ${NOW + 1})`);
  assert.ok((await (await get('/admin/letter')).text()).includes('b@example.org, a@example.org'));
  await post('/admin/letter', { action: 'remove', email: 'a@example.org' });
  assert.ok(!(await (await get('/admin/letter')).text()).includes('a@example.org'));
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

test('writing: draft, picture, publish, change, take off, delete', async () => {
  const { env, DB, MEDIA, get, post, token } = await setup();
  const pic = async (body: Uint8Array | string) => handle(new Request(`${ORIGIN}/admin/media`, { method: 'POST', body: body as BodyInit, headers: { Origin: ORIGIN, 'Cf-Access-Jwt-Assertion': token } }), env, full, NOW);
  assert.equal((await pic('<svg onload=x>')).status, 415);
  assert.equal((await pic(new Uint8Array(4 * 1024 * 1024 + 1))).status, 413);
  const { src } = (await (await pic(PNG)).json()) as { src: string };
  assert.match(src, /^\/media\/[0-9a-f]{32}\.png$/);
  const seen = await get(src);
  assert.deepEqual([seen.status, seen.headers.get('Content-Type')], [200, 'image/png']);

  // no description: kept as a draft
  let to = (await post('/admin/journal/new', { action: 'publish', title: 'Ünder the big tree', body: `Text\n![](${src})`, tags: 'Yoga, yoga ,Yoga' })).headers.get('Location')!;
  const id = /journal\/([0-9a-f]+)\?problem=alt/.exec(to)![1];
  const row = () => DB.raw.prepare('SELECT * FROM posts WHERE id = ?').get(id)!;
  assert.deepEqual([row().status, row().slug, row().tags], ['draft', 'under-the-big-tree', '["Yoga","yoga"]']);
  assert.equal((await get('/journal/under-the-big-tree')).status, 404);
  assert.ok((await (await get(`/admin/journal/${id}/preview`)).text()).includes('<title>Ünder the big tree</title>'));

  to = (await post(`/admin/journal/${id}`, { action: 'publish', title: 'Under the big tree', body: `Text\n![A tree](${src})`, tags: 'Yoga' })).headers.get('Location')!;
  assert.ok(to.endsWith('?saved'));
  assert.equal(row().published, NOW);
  const html = await (await get('/journal/under-the-big-tree')).text();
  assert.ok(html.includes(`<img src="${src}" alt="A tree"`));

  // a new title keeps the address people may have shared
  await post(`/admin/journal/${id}`, { action: 'publish', title: 'Another name', body: `![A tree](${src})`, tags: '' });
  assert.deepEqual([row().slug, row().title], ['under-the-big-tree', 'Another name']);
  await post(`/admin/journal/${id}`, { action: 'unpublish', title: 'Another name', body: `![A tree](${src})`, tags: '' });
  assert.equal((await get('/journal/under-the-big-tree')).status, 404);
  await post(`/admin/journal/${id}`, { action: 'delete' });
  assert.equal(row(), undefined);
  assert.equal(MEDIA.files.size, 0);
});

test('two posts with one title, or the name of a built page, get their own address', async () => {
  const { DB, post } = await setup();
  for (const title of ['Same', 'Same', 'Built', 'Post shell', '🌿']) await post('/admin/journal/new', { action: 'publish', title, body: 'x', tags: '' });
  assert.deepEqual(DB.raw.prepare('SELECT slug FROM posts ORDER BY rowid').all().map((r) => r.slug), ['same', 'same-2', 'built-2', 'post-shell-2', 'entry-2026-12-21']);
});

test('admin pages are private and closed to outside scripts', async () => {
  const { get } = await setup();
  for (const p of ['/admin', '/admin/times', '/admin/letter', '/admin/journal', '/admin/journal/new', '/admin/nothing']) {
    const r = await get(p);
    assert.equal(r.headers.get('Cache-Control'), 'no-store');
    assert.match(r.headers.get('Content-Security-Policy')!, /default-src 'none'/);
    assert.ok(!/undefined|null|NaN/.test((await r.text()).replace(/<script[\s\S]*<\/script>/, '')), p);
  }
});
