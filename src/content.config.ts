import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Posts written as Markdown files. Kris can also write in /admin/journal, which needs no files.
const journal = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/journal' }),
  schema: ({ image }) =>
    z.object({
      title: z.string().min(1),
      date: z.coerce.date(),
      summary: z.string().min(1),
      tags: z.array(z.string().min(1)).default([]),
      // A picture always needs words saying what it shows.
      cover: z.object({ src: image(), alt: z.string().min(3) }).optional(),
    }),
});

export const collections = { journal };
