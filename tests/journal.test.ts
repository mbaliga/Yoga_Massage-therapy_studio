import test from 'node:test';
import assert from 'node:assert/strict';
import { firstWords, inline, markdown, picturesWithoutText } from '../src/lib/markdown.ts';
import { homeHtml, listHtml, mark, rss, sitemap, type PostCard } from '../src/lib/journal.ts';
import { formatsText, mailto, money, priceText, slugify } from '../src/lib/text.ts';
import { handle } from '../worker/index.ts';
import type { Env } from '../worker/types.ts';
import { assets, d1, full, ORIGIN } from './helpers.ts';

test('nothing typed into a post becomes markup', () => {
  for (const x of ['<script>alert(1)</script>', '<img src=x onerror=1>', '[x](javascript:alert(1))', '[x](data:text/html,1)', '[x](//evil.example)', '![x](https://evil.example/p.png)', '![x](/media/a.svg)', '[a"onclick=1](https://e.example/"onclick=1)', '> <b>', '- <i>']) {
    const html = markdown(x);
    assert.ok(!/<(script|img|b|i)\b|javascript:[^<]*"|<[^>]* on\w+=/i.test(html), html);
  }
  assert.equal(markdown('![say "hi"](/media/ab1.jpg)'), '<p class="pic"><img src="/media/ab1.jpg" alt="say &quot;hi&quot;" loading="lazy" decoding="async"></p>');
});

test('the Markdown the write page offers', () => {
  assert.equal(markdown('One\ntwo\r\n\r\nThree'), '<p>One<br>two</p>\n<p>Three</p>');
  assert.equal(markdown('- a\n- b\n\n1. c\n2. d'), '<ul><li>a</li><li>b</li></ul>\n<ol><li>c</li><li>d</li></ol>');
  assert.equal(markdown('## H\ntext\n\n> q'), '<h2>H</h2>\n<p>text</p>\n<blockquote><p>q</p></blockquote>');
  assert.equal(markdown('before\n![A cup](/media/a1.jpg)\nafter').match(/<p/g)!.length, 3);
  assert.equal(inline('**b** *i* 2 * 3 * 4 [l](https://e.example/?a=1&b=2)'), '<strong>b</strong> <em>i</em> 2 * 3 * 4 <a href="https://e.example/?a=1&amp;b=2">l</a>');
  assert.equal(picturesWithoutText('![](/media/a.jpg) ![ ](/media/b.jpg) ![x](/media/c.jpg)'), 2);
  assert.equal(firstWords('## Hi\n\n![x](/media/a.jpg) **bold** and [link](https://e.example).'), 'Hi bold and link.');
  assert.ok(firstWords('word '.repeat(100)).length <= 151);
});

test('small texts', () => {
  assert.equal(priceText(null, 'EUR'), 'Ask for the price');
  assert.equal(priceText(50, null), 'Ask for the price');
  assert.equal(priceText(0, 'EUR'), 'Free');
  assert.equal(money(50, 'EUR'), '€50');
  assert.equal(money(49.5, 'EUR'), '€49.50');
  assert.equal(formatsText(['in-person', 'online']), 'In person or online');
  assert.equal(slugify('  Ça va? L’été à São Tomé! '), 'ca-va-lete-a-sao-tome');
  assert.equal(mailto('a+b@example.org', 'A & B', 'x\ny'), 'mailto:a%2Bb@example.org?subject=A%20%26%20B&body=x%0D%0Ay');
});

const card: PostCard = { slug: 'built', title: 'Built & <b>', summary: 's', tags: ['Yoga'], date: '2026-12-01T00:00:00.000Z' };

test('feeds are escaped and dated', () => {
  const feed = rss([card], { name: 'Kris Health', origin: ORIGIN });
  assert.ok(feed.includes('<title>Built &amp; &lt;b&gt;</title>') && feed.includes('Tue, 01 Dec 2026'));
  assert.ok(sitemap([card], ORIGIN).includes(`${ORIGIN}/journal/built</loc><lastmod>2026-12-01`));
  assert.ok(listHtml([]).includes('still to come'));
  assert.equal(homeHtml([]), '');
});

const slot = mark('journal');
const files = {
  '/': `<main>home ${slot.open}${slot.close} foot</main>`,
  '/journal': `<main>${slot.open}static list${slot.close}</main>`,
  '/journal/built': 'the built post',
  '/journal/index.json': JSON.stringify([card]),
  '/journal/post-shell': '<title>[[post:title]]</title><link href="/journal/[[post:slug]]">[[post:date]][[post:tags]]<main>[[post:body]]</main>',
  '/rss.xml': 'static rss', '/sitemap.xml': 'static map', '/404': 'drifted off',
};
const page = (env: Env, path: string) => handle(new Request(ORIGIN + path), env, full, Date.parse('2026-12-21'));

test('posts from the write page join the built ones, newest first', async () => {
  const DB = d1();
  const env = { ASSETS: assets(files), DB };
  assert.equal((await page(env, '/journal')).headers.get('X-From'), 'assets'); // nothing written: the plain file
  const add = DB.raw.prepare(`INSERT INTO posts (id, slug, title, body, tags, status, created, updated, published) VALUES (?, ?, ?, ?, '["Food"]', ?, 0, 0, ?)`);
  add.run('1', 'new-one', 'New $& one', '![Tea](/media/a1.jpg)\n\nHello', 'published', Date.parse('2026-12-20'));
  add.run('2', 'secret', 'Secret', 'x', 'draft', null);
  const list = await (await page(env, '/journal')).text();
  assert.ok(list.indexOf('New $&amp; one') > 0 && list.indexOf('New $&amp; one') < list.indexOf('Built &amp;'));
  assert.ok(list.includes('alt="Tea"') && !list.includes('Secret') && !list.includes('static list'));
  const home = await (await page(env, '/')).text();
  assert.ok(home.includes('/journal/new-one') && home.endsWith(' foot</main>'));
  const one = await (await page(env, '/journal/new-one')).text();
  assert.ok(one.includes('<title>New $&amp; one</title>') && one.includes('20 December 2026 · Food') && !one.includes('[['));
  assert.equal(await (await page(env, '/journal/built')).text(), 'the built post');
  for (const p of ['/journal/secret', '/journal/nope', '/journal/post-shell', '/media/a1.jpg']) {
    const r = await page(env, p);
    assert.deepEqual([r.status, await r.text()], [404, 'drifted off'], p);
  }
  for (const p of ['/journal/', '/journal/new-one/']) {
    const r = await page(env, p);
    assert.deepEqual([r.status, r.headers.get('Location')], [307, p.slice(0, -1)]);
  }
  assert.ok((await (await page(env, '/rss.xml')).text()).includes('new-one'));
  assert.ok((await (await page(env, '/sitemap.xml')).text()).includes('new-one'));
});

test('a broken or missing database never takes the site down', async () => {
  const broken = { prepare() { throw new Error('down'); } } as never;
  const err = console.error; console.error = () => {};
  for (const env of [{ ASSETS: assets(files) }, { ASSETS: assets(files), DB: broken }] as Env[])
    for (const p of ['/', '/journal', '/journal/built', '/rss.xml', '/sitemap.xml']) assert.equal((await page(env, p)).status, 200, p);
  console.error = err;
});
