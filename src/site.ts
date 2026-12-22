// Helpers for the pages. The facts are in settings.ts.
import { settings } from './settings.ts';
export { settings };

declare const process: { env: Record<string, string | undefined> } | undefined;
const env = typeof process !== 'undefined' ? process.env : {};

/** Draft marks what is still missing and hides from search engines. KRIS_MODE is set by scripts/build.mjs. */
export const draft = env.KRIS_MODE ? env.KRIS_MODE !== 'launch' : settings.draft;
export const origin = `https://${settings.domain}`;

// Links. Production: clean URLs. PREVIEW=1: flat .html files. SINGLE=1: in-page views (#yoga, #book--yoga).
const mode = env.SINGLE === '1' ? 'single' : env.PREVIEW === '1' ? 'preview' : 'site';
export const u = (path: string) => {
  const [p, hash] = path.split('#');
  if (mode === 'single') {
    const view = p === '/' ? 'home' : p.slice(1).replace(/\//g, '-');
    return '#' + view + (hash ? '--' + hash : '');
  }
  if (mode === 'preview') return (p === '/' ? '/index' : p) + '.html' + (hash ? '#' + hash : '');
  return path;
};
