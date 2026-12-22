import type { Settings } from '../src/lib/types.ts';

// The few Cloudflare types used here, so the project needs no extra package.
export interface D1Result<T> { results: T[]; meta: { changes: number } }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<D1Result<T>>;
  run(): Promise<D1Result<unknown>>;
}
export interface D1 { prepare(sql: string): D1Statement; batch(statements: D1Statement[]): Promise<D1Result<unknown>[]> }
export interface R2Object { body: ReadableStream; httpMetadata?: { contentType?: string } }
export interface R2 {
  get(key: string): Promise<R2Object | null>;
  put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  ASSETS: { fetch(request: Request | URL | string): Promise<Response> };
  DB?: D1;
  MEDIA?: R2;
  ACCESS_TEAM?: string; // https://<team>.cloudflareaccess.com
  ACCESS_AUD?: string; // the Access application's audience tag
}

/** Everything a handler needs. Tests pass their own settings and clock. */
export interface Ctx {
  request: Request;
  url: URL;
  env: Env;
  settings: Settings;
  now: number;
}

export interface RequestRow {
  id: string; idem: string; created: number; offer: string; offer_name: string; format: 'in-person' | 'online';
  start: number | null; end: number | null; preferred: string | null; name: string; email: string; note: string | null;
  zone: string | null; status: 'pending' | 'confirmed' | 'declined' | 'cancelled'; delete_after: number;
}
export interface PostRow {
  id: string; slug: string; title: string; body: string; tags: string; status: 'draft' | 'published';
  created: number; updated: number; published: number | null;
}
