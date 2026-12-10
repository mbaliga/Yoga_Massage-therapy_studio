import { defineConfig } from 'astro/config';

// PREVIEW=1 builds flat .html files for the in-chat preview; production uses clean URLs.
const preview = process.env.PREVIEW === '1' || process.env.SINGLE === '1';

export default defineConfig({
  site: 'https://kris.health',
  build: { format: preview ? 'file' : 'directory', assets: preview ? 'assets' : '_astro' },
  trailingSlash: preview ? 'ignore' : 'never',
});
