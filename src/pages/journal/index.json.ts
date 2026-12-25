import { posts } from '../../posts.ts';
// The Worker reads this to put built posts and posts from /admin in one list.
export const GET = async () => new Response(JSON.stringify(await posts()), { headers: { 'Content-Type': 'application/json' } });
