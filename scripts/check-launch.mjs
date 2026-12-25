// npm run check:launch: what is still missing. Fails while something required is missing or wrong.
// `node scripts/check-launch.mjs --mistakes-only` fails only on mistakes; every build runs that.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { check } from '../src/lib/launch.ts';
import { items } from '../src/data/library.ts';
import { picturesWithoutText } from '../src/lib/markdown.ts';

const { settings } = await import(process.env.KRIS_FIXTURE ? '../tests/fixtures/settings.ts' : '../src/settings.ts');
const mistakesOnly = process.argv.includes('--mistakes-only');
const r = check(settings);

for (const i of items) {
  if (!i.href) r.wrong.push(`library “${i.title}” has no link or file`);
  else if (i.href.startsWith('/') ? !existsSync(`public${i.href}`) : !/^https:\/\/\S+$/.test(i.href)) r.wrong.push(`library “${i.title}”: ${i.href} doesn’t exist in public/ and isn’t a full https address`);
}
const posts = readdirSync('src/content/journal', { recursive: true }).filter((f) => String(f).endsWith('.md'));
for (const f of posts) if (picturesWithoutText(readFileSync(`src/content/journal/${f}`, 'utf8'))) r.wrong.push(`journal ${f}: a picture has no words saying what it shows`);
if (!items.length) r.later.push('library: nothing on the shelf, so the page says so');
if (!posts.length) r.later.push('journal: no built entries (Kris can write in /admin/journal once the site is up)');

const show = (title, list) => list.length && console.log(`\n${title}\n${list.map((x) => `  - ${x}`).join('\n')}`);
show('Mistakes in src/settings.ts or the content:', r.wrong);
if (!mistakesOnly) {
  show('Needed before launch:', r.required);
  show('Can come later (left out of the site until then):', r.later);
  if (!r.wrong.length && !r.required.length) console.log('\nEvery required fact is there. Set draft: false in src/settings.ts to launch.');
  console.log('\nThe questions for Kris are in docs/FOR_KRIS.md.');
}
process.exit(r.wrong.length || (!mistakesOnly && r.required.length) ? 1 : 0);
