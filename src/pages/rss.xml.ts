import { posts } from '../posts.ts';
import { rss } from '../lib/journal.ts';
import { origin, settings } from '../site.ts';
export const GET = async () => new Response(rss(await posts(), { name: settings.name, origin }), { headers: { 'Content-Type': 'application/rss+xml' } });
