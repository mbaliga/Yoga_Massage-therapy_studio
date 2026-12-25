import { settings } from '../src/settings.ts';
import type { Settings } from '../src/lib/types.ts';
import type { Env } from './types.ts';
import { cleanUp, getTimes, postBook, postLetter } from './book.ts';
import { media, withPosts } from './journal.ts';
import { admin } from './admin.ts';
import { json, text } from './http.ts';

// Runs only for the paths in wrangler.jsonc > assets.run_worker_first. Everything else is a plain file.

export async function handle(request: Request, env: Env, s: Settings = settings, now = Date.now()): Promise<Response> {
  const url = new URL(request.url);
  const c = { request, url, env, settings: s, now };
  const path = url.pathname;
  const read = request.method === 'GET' || request.method === 'HEAD';

  if (path === '/admin' || path.startsWith('/admin/')) return admin(c);
  if (path.startsWith('/api/')) {
    if (path === '/api/times') return read ? getTimes(c) : text('Method not allowed', 405);
    if (path === '/api/book') return request.method === 'POST' ? postBook(c) : text('Method not allowed', 405);
    if (path === '/api/letter') return request.method === 'POST' ? postLetter(c) : text('Method not allowed', 405);
    return json({ ok: false, reason: 'not-found' }, 404);
  }
  if (!read) return text('Method not allowed', 405);
  if (path.startsWith('/media/')) return media(c);
  return withPosts(c);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch (e) {
      console.error(e);
      return new URL(request.url).pathname.startsWith('/api/') ? json({ ok: false, reason: 'error' }, 500) : text('Something went wrong. Please try again in a minute.', 500);
    }
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    if (env.DB) await cleanUp(env.DB, Date.now());
  },
};
