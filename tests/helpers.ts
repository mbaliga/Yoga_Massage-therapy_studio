import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { D1, D1Result, D1Statement, Env, R2 } from '../worker/types.ts';

/** D1 on Node's own SQLite, with the real migrations. */
export function d1(): D1 & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(new URL('../migrations/0001_start.sql', import.meta.url), 'utf8'));
  const stmt = (sql: string, args: unknown[] = []): D1Statement => {
    const exec = <T>(): D1Result<T> => {
      const s = raw.prepare(sql);
      const a = args as never[];
      if (/^\s*SELECT|RETURNING/i.test(sql)) return { results: s.all(...a) as T[], meta: { changes: 0 } };
      return { results: [], meta: { changes: Number(s.run(...a).changes) } };
    };
    return { bind: (...v) => stmt(sql, v), first: async <T>() => exec<T>().results[0] ?? null, all: async <T>() => exec<T>(), run: async () => exec() };
  };
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { raw.exec('BEGIN'); try { const r = []; for (const s of list) r.push(await s.all()); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; } } };
}

export function r2(): R2 & { files: Map<string, ArrayBuffer> } {
  const files = new Map<string, ArrayBuffer>();
  return {
    files,
    get: async (k) => (files.has(k) ? { body: new Response(files.get(k)).body! } : null),
    put: async (k, v) => files.set(k, v),
    delete: async (k) => { for (const x of [k].flat()) files.delete(x); },
  };
}

/** The built site, as a map from path to page. */
export const assets = (files: Record<string, string>): Env['ASSETS'] => ({
  fetch: async (r) => {
    const path = new URL(r instanceof Request ? r.url : r).pathname;
    return path in files ? new Response(files[path], { headers: { 'X-From': 'assets' } }) : new Response(files['/404'] ?? '', { status: 404 });
  },
});

export { settings as full } from './fixtures/settings.ts';

export const ORIGIN = 'https://kris.health';
export const TEAM = 'https://test-team.cloudflareaccess.com';

/** A stand-in for Cloudflare Access: makes keys and signs tokens. */
export async function access() {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
  const b64 = (x: string | ArrayBuffer) => Buffer.from(x as string).toString('base64url');
  const sign = async (claims: object, head: object = { alg: 'RS256', kid: 'k1' }) => {
    const body = `${b64(JSON.stringify(head))}.${b64(JSON.stringify(claims))}`;
    return `${body}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(body)))}`;
  };
  return { sign, keys: { keys: [jwk] } };
}
