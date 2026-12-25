import type { Ctx, D1, PostRow } from './types.ts';
import { fillPost, fillSlot, homeHtml, listHtml, longDate, newestFirst, rss, sitemap, type PostCard } from '../src/lib/journal.ts';
import { firstWords, markdown } from '../src/lib/markdown.ts';
import { esc } from '../src/lib/text.ts';
import { PAGE_CSP, SAFE_HEADERS } from './http.ts';

// Adds the posts Kris wrote in /admin to the built pages. If anything here fails, the built page is served as it is.

const PIC = /!\[([^\]\n]*)\]\((\/media\/[a-z0-9]+\.(?:jpg|png|webp))\)/;

export function card(p: PostRow): PostCard {
  const pic = PIC.exec(p.body);
  return {
    slug: p.slug, title: p.title, summary: firstWords(p.body), tags: JSON.parse(p.tags),
    date: new Date(p.published ?? p.created).toISOString(),
    cover: pic ? { alt: pic[1], src: pic[2] } : null,
  };
}

const published = async (db: D1, limit: number) =>
  (await db.prepare(`SELECT * FROM posts WHERE status = 'published' ORDER BY published DESC LIMIT ?1`).bind(limit).all<PostRow>()).results.map(card);

/** A built file, answered to the visitor. */
async function asset(c: Ctx, path: string): Promise<Response> {
  const r = await c.env.ASSETS.fetch(new Request(new URL(path, c.url), { method: c.request.method, headers: c.request.headers, redirect: 'manual' }));
  const out = new Response(r.body, r);
  for (const [k, v] of Object.entries({ ...SAFE_HEADERS, 'Content-Security-Policy': PAGE_CSP })) out.headers.set(k, v);
  return out;
}
/** A built file, for use in here. */
const plainAsset = (c: Ctx, path: string) => c.env.ASSETS.fetch(new Request(new URL(path, c.url)));

/** Posts that were built into the site from Markdown files. */
async function builtIn(c: Ctx): Promise<PostCard[]> {
  const r = await plainAsset(c, '/journal/index.json');
  return r.ok ? r.json() : [];
}

function send(body: string, type: string, status = 200): Response {
  return new Response(body, { status, headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=0, must-revalidate', 'Content-Security-Policy': PAGE_CSP, ...SAFE_HEADERS } });
}
const HTML = 'text/html; charset=utf-8';

export async function withPosts(c: Ctx): Promise<Response> {
  const path = c.url.pathname.length > 1 ? c.url.pathname.replace(/\/+$/, '') : '/';
  // One address per page: /journal/x/ goes to /journal/x, as Cloudflare does for the plain files.
  if (path !== c.url.pathname) return new Response(null, { status: 307, headers: { Location: path + c.url.search } });
  if (path === '/journal/post-shell') return missing(c);
  const db = c.env.DB;
  if (!db) return asset(c, path);
  try {
    const slug = /^\/journal\/([a-z0-9-]+)$/.exec(path)?.[1];
    if (slug) {
      const built = await plainAsset(c, path);
      if (built.ok) return asset(c, path);
      const post = await db.prepare(`SELECT * FROM posts WHERE slug = ?1 AND status = 'published'`).bind(slug).first<PostRow>();
      return post ? await postPage(c, post) : missing(c);
    }
    if (!['/', '/journal', '/rss.xml', '/sitemap.xml'].includes(path)) return asset(c, path);
    const mine = await published(db, path === '/' ? 3 : 1000);
    if (!mine.length) return asset(c, path);
    const all = [...mine, ...(await builtIn(c))].sort(newestFirst);
    const origin = `https://${c.settings.domain}`;
    if (path === '/rss.xml') return send(rss(all, { name: c.settings.name, origin }), 'application/rss+xml; charset=utf-8');
    if (path === '/sitemap.xml') return send(sitemap(all, origin), 'application/xml; charset=utf-8');
    const page = await plainAsset(c, path);
    if (!page.ok) return page;
    return send(fillSlot(await page.text(), 'journal', path === '/' ? homeHtml(all) : listHtml(all)), HTML);
  } catch (e) {
    console.error('journal', e);
    return asset(c, path);
  }
}

/** The site's own 404 page. */
async function missing(c: Ctx): Promise<Response> {
  const r = await plainAsset(c, '/404');
  return send(await r.text(), HTML, 404);
}

export async function postPage(c: Ctx, post: PostRow, preview = false): Promise<Response> {
  const shell = await plainAsset(c, '/journal/post-shell');
  if (!shell.ok) return missing(c);
  const { summary, tags, date } = card(post);
  const page = fillPost(await shell.text(), {
    title: esc(post.title), summary: esc(summary), slug: esc(post.slug), iso: esc(date), date: esc(longDate(date)),
    tags: tags.map((t) => ` · ${esc(t)}`).join(''), body: markdown(post.body),
  });
  const r = send(page, HTML);
  if (preview) { r.headers.set('Cache-Control', 'no-store'); r.headers.set('X-Robots-Tag', 'noindex'); }
  return r;
}

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** What a picture really is, from its first bytes. */
export function pictureType(b: Uint8Array): 'jpg' | 'png' | 'webp' | null {
  const is = (at: number, ...x: number[]) => x.every((v, i) => b[at + i] === v);
  if (is(0, 0xff, 0xd8, 0xff)) return 'jpg';
  if (is(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'webp';
  return null;
}

/** GET /media/<name> */
export async function media(c: Ctx): Promise<Response> {
  const m = /^\/media\/([a-z0-9]+\.(jpg|png|webp))$/.exec(c.url.pathname);
  const file = m && c.env.MEDIA ? await c.env.MEDIA.get(m[1]) : null;
  if (!m || !file) return missing(c);
  return new Response(file.body, {
    headers: { 'Content-Type': TYPES[m[2]], 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Security-Policy': "default-src 'none'", ...SAFE_HEADERS },
  });
}
