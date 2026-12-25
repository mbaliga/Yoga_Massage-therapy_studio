import { getCollection } from 'astro:content';
import { newestFirst, type PostCard } from './lib/journal.ts';

export const entries = () => getCollection('journal');

export async function posts(): Promise<PostCard[]> {
  return (await entries())
    .map((p) => ({
      slug: p.id, title: p.data.title, summary: p.data.summary, tags: p.data.tags, date: p.data.date.toISOString(),
      cover: p.data.cover ? { src: p.data.cover.src.src, alt: p.data.cover.alt } : null,
    }))
    .sort(newestFirst);
}
