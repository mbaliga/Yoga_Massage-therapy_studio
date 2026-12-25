import { posts } from '../posts.ts';
import { sitemap } from '../lib/journal.ts';
import { origin } from '../site.ts';
export const GET = async () => new Response(sitemap(await posts(), origin), { headers: { 'Content-Type': 'application/xml' } });
