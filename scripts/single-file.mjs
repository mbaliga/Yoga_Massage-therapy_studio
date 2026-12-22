// Builds dist-single/kris-health.html: the whole site in one self-contained file.
// Usage: npm run single
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const out = 'dist-single';
execSync(`npx astro build --outDir ${out}/site`, { stdio: 'inherit', env: { ...process.env, SINGLE: '1', KRIS_MODE: 'draft' } });
const dir = `${out}/site`;
const read = (f) => readFileSync(join(dir, f), 'utf8');

// Pages -> views
const pages = [['index.html', 'home'], ['yoga.html', 'yoga'], ['massage.html', 'massage'], ['journal.html', 'journal'],
  ['library.html', 'library'], ['book.html', 'book'], ['about.html', 'about'], ['privacy.html', 'privacy']];
for (const f of readdirSync(join(dir, 'journal'))) if (f.endsWith('.html') && f !== 'post-shell.html') pages.push([`journal/${f}`, 'journal-' + f.replace('.html', '')]);

const mainOf = (html) => html.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1].replace(/<script type="module"[\s\S]*?<\/script>/g, '');
// The preview is always a draft: it marks what is still missing.
const titleOf = (html) => html.match(/<title>([\s\S]*?)<\/title>/)[1];
const sections = pages.map(([f, v]) => {
  const html = read(f);
  return `<section data-view="${v}" data-title="${titleOf(html).replace(/"/g, '&quot;')}"${v === 'home' ? '' : ' hidden'}>${mainOf(html)}</section>`;
}).join('\n');

// Small page styles are inlined in each page's <head>; collect them all (deduped).
const headStyles = new Set();
for (const [f] of pages) for (const m of read(f).matchAll(/<style>([\s\S]*?)<\/style>/g)) headStyles.add(m[1]);

let shell = read('index.html');
shell = shell.replace(/<style>[\s\S]*?<\/style>/g, '');
shell = shell.replace(/<main([^>]*)>[\s\S]*?<\/main>/, (_, a) => `<main${a}>\n${sections}\n</main>`);

// CSS: inline every stylesheet, fonts as data URIs (woff2 only)
const assets = readdirSync(join(dir, 'assets'));
let css = [...assets.filter((a) => a.endsWith('.css')).map((a) => read(`assets/${a}`)), ...headStyles].join('\n');
css = css.replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, '');
css = css.replace(/url\(\/?assets\/([^)]+\.woff2)\)/g, (_, f) =>
  `url(data:font/woff2;base64,${readFileSync(join(dir, 'assets', f)).toString('base64')})`);
shell = shell.replace(/<link rel="stylesheet"[^>]*>/g, '').replace(/<script type="module"[^>]*><\/script>/g, '');
shell = shell.replace(/<script type="module">[\s\S]*?<\/script>/g, '');
shell = shell.replace('</head>', () => `<style>${css}</style>\n</head>`);

// JS: one bundle
const js = await build({ entryPoints: ['src/scripts/single.ts'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020' });
shell = shell.replace('</body>', () => `<script>${js.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>\n</body>`);
// favicon inline
const fav = read('favicon.svg');
shell = shell.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(fav)}">`);

// Nothing else lies beside a single file.
shell = shell.replace(/<link rel="(apple-touch-icon|alternate|canonical)"[^>]*>/g, '').replace(/<a class="act quiet[^>]*href="\/rss\.xml"[\s\S]*?<\/a>/g, '');
writeFileSync(`${out}/kris-health.html`, shell);
console.log(`${out}/kris-health.html`, Math.round(shell.length / 1024) + ' KB', existsSync(out));
