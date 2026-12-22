// Runs the built site and its Worker in wrangler's local copy of Cloudflare and uses it like a visitor.
// Needs dist-rehearsal (node scripts/build.mjs --rehearse), dist-single (npm run single) and Chrome. Nothing leaves this computer.
import { execFileSync, spawn } from 'node:child_process';
import { rmSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { settings } from '../src/settings.ts';
import { choices } from '../src/lib/slots.ts';
import { browse } from './browser.mjs';

const PORT = 8799;
const at = `http://localhost:${PORT}`;
const conf = 'wrangler.e2e.jsonc';
const state = '.wrangler/e2e';

// The real configuration, with the lines from docs/LAUNCH.md step 4 switched on the way it says.
let text = readFileSync('wrangler.jsonc', 'utf8');
if (/^\s*\/\/ "d1_databases"/m.test(text)) text = text.replace(/("observability": .*\})\n/, '$1,\n').replace(/^(\s*)\/\/ ("(?:d1_databases|r2_buckets|vars)")/gm, '$1$2');
const parsed = JSON.parse(text.replace(/(^|\s)\/\/.*$/gm, ''));
assert.ok(parsed.d1_databases && parsed.r2_buckets && parsed.vars, 'the lines from step 4 could not be switched on');
delete parsed.routes;
delete parsed.$schema;
parsed.assets.directory = './dist-rehearsal';
parsed.d1_databases[0].database_id = '00000000-0000-0000-0000-000000000000';
writeFileSync(conf, JSON.stringify(parsed, null, 2));
rmSync(state, { recursive: true, force: true });

const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
const wrangler = (...a) => execFileSync('npx', ['--yes', 'wrangler@4', ...a, '--config', conf], { stdio: 'inherit', env });
wrangler('deploy', '--dry-run');
wrangler('d1', 'migrations', 'apply', 'kris-health', '--local', '--persist-to', state);
wrangler('d1', 'execute', 'kris-health', '--local', '--persist-to', state, '--command',
  `INSERT INTO posts (id, slug, title, body, tags, status, created, updated, published) VALUES ('a', 'a-test', 'A test & more', 'Hello **there**', '["One"]', 'published', 1, 1, 1766000000000)`);

const dev = spawn('npx', ['--yes', 'wrangler@4', 'dev', '--config', conf, '--port', String(PORT), '--persist-to', state], { stdio: 'inherit', env, detached: true });
const stop = () => { try { process.kill(-dev.pid); } catch { /* already gone */ } rmSync(conf, { force: true }); };
const get = (p, o) => fetch(at + p, { redirect: 'manual', ...o });
const post = (p, body, origin = at) => get(p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });

try {
  for (let i = 0; ; i++) {
    try { await get('/robots.txt'); break; } catch (e) { if (i > 60) throw e; await new Promise((r) => setTimeout(r, 1000)); }
  }
  for (const p of ['/', '/yoga', '/massage', '/journal', '/library', '/book', '/about', '/privacy', '/rss.xml', '/sitemap.xml', '/robots.txt', '/social.png']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff', `${p} headers`);
    await r.arrayBuffer();
  }
  for (const p of ['/yoga/', '/journal/', '/journal/a-test/']) assert.ok([301, 307, 308].includes((await get(p)).status), p);
  for (const p of ['/nope', '/journal/nope', '/journal/post-shell', '/media/abc.jpg']) assert.equal((await get(p)).status, 404, p);

  assert.match(await (await get('/')).text(), /\/journal\/a-test/);
  assert.match(await (await get('/journal')).text(), /A test &amp; more/);
  const one = await (await get('/journal/a-test')).text();
  assert.match(one, /<h1[^>]*>A test &amp; more<\/h1>/);
  assert.match(one, /<strong>there<\/strong>/);
  assert.ok(!one.includes('[['), 'an unfilled place');
  assert.match(await (await get('/rss.xml')).text(), /a-test/);
  assert.match(await (await get('/sitemap.xml')).text(), /a-test/);

  const c = choices(settings.services)[0];
  const { times } = await (await get(`/api/times?offer=${c.id}`)).json();
  const ask = { offer: c.id, format: c.formats[0], start: times?.[0], preferred: 'Mornings', name: 'Test', email: 'test@example.org', zone: 'UTC', key: 'e2e-e2e-e2e-e2e-1', website: '' };
  const [a, b] = await Promise.all([post('/api/book', ask), post('/api/book', ask)]);
  assert.deepEqual([a.status, b.status], [200, 200]);
  assert.deepEqual(await a.json(), await b.json());
  assert.equal((await post('/api/book', { ...ask, key: 'e2e-e2e-e2e-e2e-2' }, 'https://other.example')).status, 403);
  assert.equal((await post('/api/book', { ...ask, email: 'x' })).status, 400);
  assert.equal((await post('/api/letter', { email: 'test@example.org' })).status, 200);
  await browse(at, new URL('../dist-single/kris-health.html', import.meta.url).href);
  const codes = [];
  for (let i = 0; i < 10; i++) codes.push((await post('/api/book', { ...ask, key: `e2e-many-many-many-${i}` })).status);
  assert.ok(codes.includes(429), `limit: ${codes}`);

  for (const p of ['/admin', '/admin/letter', '/admin/journal/new']) assert.equal((await get(p)).status, 403, p);
  assert.equal((await get('/admin', { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } })).status, 403);
  console.log('\nThe Worker did everything it should.');
} finally {
  stop();
}
process.exit(0);
