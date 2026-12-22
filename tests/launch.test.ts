import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check } from '../src/lib/launch.ts';
import { settings } from '../src/settings.ts';
import { PAGE_CSP, SAFE_HEADERS } from '../worker/http.ts';
import { full } from './helpers.ts';

test('the launch check names each missing fact, and is quiet when all are there', () => {
  assert.deepEqual(check(full).required, []);
  assert.deepEqual(check(full).wrong, []);
  const blank = { ...full, email: null, responsible: null, nameConfirmed: false, placeConfirmed: false, place: { ...full.place, city: null } };
  assert.deepEqual(check(blank).required.map((x) => x.split(':')[0]), ['name', 'email', 'responsible', 'place.city', 'place']);
});

test('the real settings have no mistakes', () => assert.deepEqual(check(settings).wrong, []));

test('mistakes are caught', () => {
  const y = full.services[0];
  const bad: [string, object][] = [
    ['time zone', { place: { ...full.place, timezone: 'Lisbon' } }], ['address', { email: 'x' }], ['instagram', { instagram: 'https://instagram.com/' }],
    ['currency', { currency: null }], ['currency', { currency: 'euro' }], ['hours', { hours: { 1: [['9:00', '12:00']] } }], ['hours', { hours: { 1: [['12:00', '09:00']] } }],
    ['same id', { services: [y, y] }], ['small letters', { services: [{ ...y, offers: [{ ...y.offers![0], id: 'Yoga 1' }] }] }], ['booking', { booking: { ...full.booking, stepMinutes: 0 } }],
  ];
  for (const [word, change] of bad) assert.ok(check({ ...full, ...change }).wrong.some((w) => w.includes(word)), word);
});

test('plain files and pages from the Worker get the same protection', () => {
  const h = readFileSync('public/_headers', 'utf8');
  assert.ok(h.includes(`Content-Security-Policy: ${PAGE_CSP}\n`));
  for (const [k, v] of Object.entries(SAFE_HEADERS)) assert.ok(h.includes(`${k}: ${v}`), k);
});

test('the Worker runs first on every path it answers', () => {
  const conf = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/(^|\s)\/\/.*$/gm, ''));
  for (const p of ['/', '/journal', '/journal/*', '/rss.xml', '/sitemap.xml', '/media/*', '/api/*', '/admin', '/admin/*']) assert.ok(conf.assets.run_worker_first.includes(p), p);
  assert.equal(conf.workers_dev, false);
});

// ---- Colours (WCAG AA) in both modes, read from the stylesheet itself

const css = readFileSync('src/styles/global.css', 'utf8');
const token = (name: string, mode: 0 | 1) => new RegExp(`--${name}: light-dark\\((#\\w{6}), (#\\w{6})\\)`).exec(css)![mode + 1];
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c: number[]) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const mode of [0, 1] as const) {
  test(`text is readable in ${mode ? 'dark' : 'light'} mode`, () => {
    const c = (n: string) => rgb(token(n, mode));
    const at = (a: string, b: string, t: number) => c(a).map((v, i) => v + (c(b)[i] - v) * t);
    for (const n of ['ink', 'mute', 'blue']) assert.ok(ratio(c(n), c('bg')) >= 4.5, `${n} on the page`);
    for (const t of [0, 0.5, 1]) assert.ok(ratio(c('ink'), at('sky-top', 'sky-mid', t)) >= 4.5, `ink on the sky at ${t}`);
    // Quiet text starts below the menu: 130 px down a 520 px sky whose middle colour sits at 55%.
    for (const n of ['mute', 'blue']) assert.ok(ratio(c(n), at('sky-top', 'sky-mid', 130 / 286)) >= (n === 'mute' ? 4.5 : 3), `${n} on the sky`);
    assert.ok(ratio(c('bg'), c('blue')) >= 4.5, 'text on the solid button');
    assert.ok(ratio(c('field'), c('bg')) >= 3, 'edges of fields');
  });
}
