// Reads a finished launch build the way a visitor would, and fails if anything unfinished got through.
// Usage: node scripts/check-dist.mjs dist
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'dist';
const problems = [];
const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile());
const LEAKS = [
  [/data-gap|◌/, 'a gap mark'], [/\b(null|undefined|NaN)\b|\[object /, 'an empty value'], [/lorem ipsum|\bTODO\b|\bTBC\b|\bTBD\b|\bXXX\b/i, 'filler text'],
  [/\bplaceholder\b|\bsample\b|\bdraft\b/i, 'draft wording'], [/\[\[/, 'an unfilled place'], [/golden milk|ten minutes before the phone/i, 'a made-up journal post'],
];

const pages = files.filter((f) => f.endsWith('.html') && !f.includes('post-shell'));
const titles = new Map();
for (const f of pages) {
  const html = readFileSync(join(dir, f), 'utf8');
  // Scripts and styles go; attributes stay, except the hint attribute named "placeholder".
  const seen = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '').replace(/\splaceholder="([^"]*)"/g, ' $1');
  for (const [re, what] of LEAKS) { const m = re.exec(seen); if (m) problems.push(`${f}: ${what}: …${seen.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, ' ')}…`); }
  const need = (re, what) => { if (!re.test(html)) problems.push(`${f}: no ${what}`); };
  need(/<title>[^<]{8,}<\/title>/, 'title'); need(/<meta name="description" content="[^"]{20,}"/, 'description');
  need(/<link rel="canonical" href="https:\/\/[^"]+"/, 'canonical address'); need(/<meta property="og:image" content="https:\/\/[^"]+\.png"/, 'social picture');
  need(/<html lang="en"/, 'language');
  const h1 = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1 !== 1 && !f.startsWith('book')) problems.push(`${f}: ${h1} main headings`);
  if (/<img(?![^>]*\balt="[^"]+")[^>]*>/.test(html)) problems.push(`${f}: a picture without words`);
  if (!f.startsWith('404') && /name="robots" content="noindex"/.test(html)) problems.push(`${f}: hidden from search engines`);
  const title = /<title>([^<]*)/.exec(html)?.[1];
  if (titles.has(title)) problems.push(`${f}: same title as ${titles.get(title)}`);
  titles.set(title, f);
  for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
    const p = link === '/' ? 'index.html' : link.slice(1);
    if (![p, `${p}.html`, `${p}/index.html`].some((x) => existsSync(join(dir, x)) && statSync(join(dir, x)).isFile())) problems.push(`${f}: ${link} leads nowhere`);
  }
}
for (const f of ['rss.xml', 'sitemap.xml', 'robots.txt', 'journal/index.json']) {
  if (!existsSync(join(dir, f))) { problems.push(`${f} is missing`); continue; }
  const t = readFileSync(join(dir, f), 'utf8');
  if (/undefined|NaN|\[object |"?null"?(?!,|\})/.test(t.replace(/"cover":null/g, ''))) problems.push(`${f}: an empty value`);
}
if (/Disallow: \/\n/.test(existsSync(join(dir, 'robots.txt')) ? readFileSync(join(dir, 'robots.txt'), 'utf8') : '')) problems.push('robots.txt hides the whole site');
if (pages.length < 9) problems.push(`only ${pages.length} pages`);

if (problems.length) { console.error(`${dir} isn't ready:\n${problems.map((p) => `  - ${p}`).join('\n')}`); process.exit(1); }
console.log(`${dir}: ${pages.length} pages read, nothing unfinished in them.`);
