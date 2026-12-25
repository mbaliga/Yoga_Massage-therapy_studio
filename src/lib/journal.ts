import { esc } from './text.ts';

// The journal has two sources: Markdown files built into the site, and posts Kris writes in /admin (kept in D1).
// Both go through these functions, so the static page and the Worker's page look the same.

export interface PostCard {
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  date: string; // ISO
  cover?: { src: string; alt: string } | null;
}

export const newestFirst = (a: PostCard, b: PostCard) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug < b.slug ? -1 : 1);

export const shortDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
export const longDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

type Link = (path: string) => string;
const same: Link = (p) => p;

export function listHtml(posts: PostCard[], link: Link = same): string {
  if (!posts.length) return EMPTY;
  const tags = [...new Set(posts.flatMap((p) => p.tags))].sort();
  const filter = tags.length > 1
    ? `<div class="tags" role="group" aria-label="Filter by tag" data-filter="journal"><button type="button" aria-pressed="true" data-k="">All</button>${tags.map((t) => `<button type="button" aria-pressed="false" data-k="${esc(t)}">${esc(t)}</button>`).join('')}</div>`
    : '';
  const items = posts.map((p) => `<li data-tags="${esc(JSON.stringify(p.tags))}"><a href="${esc(link('/journal/' + p.slug))}">${
    p.cover ? `<img class="cover" src="${esc(p.cover.src)}" alt="${esc(p.cover.alt)}" loading="lazy" decoding="async">` : ''
  }<span class="mute meta">${[shortDate(p.date), ...p.tags.map(esc)].join(' · ')}</span><h2>${esc(p.title)}</h2><p class="mute">${esc(p.summary)}</p></a></li>`).join('');
  return `${filter}<ul class="rule posts">${items}</ul>`;
}

export const EMPTY = '<p class="empty">The first entry is still to come.</p>';

export function homeHtml(posts: PostCard[], link: Link = same): string {
  if (!posts.length) return '';
  return `<section class="col sec top0 home-journal"><h2 class="small-h">Journal</h2><ul class="short">${posts.slice(0, 3)
    .map((p) => `<li><a href="${esc(link('/journal/' + p.slug))}">${esc(p.title)}</a><span class="mute">${shortDate(p.date)}</span></li>`)
    .join('')}</ul><a class="act" href="${esc(link('/journal'))}">All entries</a></section>`;
}

export function rss(posts: PostCard[], site: { name: string; origin: string }): string {
  const item = (p: PostCard) => `<item><title>${esc(p.title)}</title><link>${esc(`${site.origin}/journal/${p.slug}`)}</link><guid>${esc(`${site.origin}/journal/${p.slug}`)}</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate><description>${esc(p.summary)}</description>${p.tags.map((t) => `<category>${esc(t)}</category>`).join('')}</item>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${esc(site.name)} journal</title><link>${esc(site.origin)}/journal</link><atom:link href="${esc(site.origin)}/rss.xml" rel="self" type="application/rss+xml"/><description>Journal entries from ${esc(site.name)}</description><language>en</language>${posts.slice(0, 50).map(item).join('')}</channel></rss>\n`;
}

export const PAGES = ['/', '/yoga', '/massage', '/journal', '/library', '/book', '/about', '/privacy'];

export function sitemap(posts: PostCard[], origin: string): string {
  const url = (path: string, mod?: string) => `<url><loc>${esc(origin + path)}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ''}</url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${PAGES.map((p) => url(p === '/' ? '/' : p)).join('')}${posts.map((p) => url('/journal/' + p.slug, p.date)).join('')}</urlset>\n`;
}

// Places in the built pages that the Worker fills with posts from D1.
export const mark = (name: string) => ({ open: `<div data-slot="${name}">`, close: `</div><!--/slot:${name}-->` });

/** Replace what is between a slot's marks. Returns the page unchanged when the slot isn't there. */
export function fillSlot(html: string, name: string, content: string): string {
  const { open, close } = mark(name);
  const a = html.indexOf(open);
  const b = html.indexOf(close, a);
  if (a < 0 || b < 0) return html;
  return html.slice(0, a + open.length) + content + html.slice(b);
}

/** Fill the [[name]] places of the built post page. Values must already be escaped. */
export const fillPost = (shell: string, values: Record<string, string>) =>
  shell.replace(/\[\[post:([a-z]+)\]\]/g, (_, k: string) => values[k] ?? '');
