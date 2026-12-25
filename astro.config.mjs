import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

// PREVIEW=1 and SINGLE=1 build flat .html files for previews; the real site uses clean URLs.
const preview = process.env.PREVIEW === '1' || process.env.SINGLE === '1';
const file = (p) => fileURLToPath(new URL(p, import.meta.url));

// The test build swaps the settings for made-up ones (scripts/build.mjs --fixture).
const fixture = {
  name: 'made-up-settings',
  enforce: 'pre',
  async resolveId(id, from) {
    if (!process.env.KRIS_FIXTURE || !id.endsWith('/settings.ts')) return null;
    const r = await this.resolve(id, from, { skipSelf: true });
    return r?.id === file('./src/settings.ts') ? file('./tests/fixtures/settings.ts') : r;
  },
};

export default defineConfig({
  site: 'https://kris.health',
  build: { format: preview ? 'file' : 'directory', assets: preview ? 'assets' : '_astro' },
  trailingSlash: preview ? 'ignore' : 'never',
  vite: { plugins: [fixture] },
});
