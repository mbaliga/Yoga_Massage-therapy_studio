import type { Env } from './types.ts';

// The admin sits behind Cloudflare Access. Access signs every request it lets through; this checks that signature,
// so the admin stays shut if Access is missing, switched off or bypassed. Not configured = nobody gets in.

interface Jwk extends JsonWebKey { kid?: string }
type FetchKeys = (url: string) => Promise<{ keys?: Jwk[] }>;

const fetchKeys: FetchKeys = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error('keys unavailable');
  return r.json();
};

const cache = new Map<string, { at: number; keys: Jwk[] }>();
export const forgetKeys = () => cache.clear();

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (s: string) => JSON.parse(new TextDecoder().decode(bytes(s)));

async function keyFor(team: string, kid: string, now: number, load: FetchKeys): Promise<Jwk | undefined> {
  const hit = cache.get(team);
  const known = hit && now - hit.at < 36e5 ? hit.keys.find((k) => k.kid === kid) : undefined;
  if (known) return known;
  if (hit && now - hit.at < 3e4) return undefined; // an unknown key can't make us fetch over and over
  const keys = (await load(`${team}/cdn-cgi/access/certs`)).keys ?? [];
  cache.set(team, { at: now, keys });
  return keys.find((k) => k.kid === kid);
}

/** The signed-in person's address, or null. */
export async function signedIn(request: Request, env: Env, now: number, load: FetchKeys = fetchKeys): Promise<string | null> {
  const team = env.ACCESS_TEAM?.replace(/\/+$/, '');
  const aud = env.ACCESS_AUD;
  if (!team || !aud || !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(team)) return null;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  try {
    const [h, p, s, extra] = token.split('.');
    if (!h || !p || !s || extra !== undefined) return null;
    const head = part(h);
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
    const jwk = await keyFor(team, head.kid, now, load);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(s), new TextEncoder().encode(`${h}.${p}`)))) return null;
    const claims = part(p);
    const sec = now / 1000;
    if (claims.iss !== team) return null;
    if (!(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(aud)) return null;
    if (typeof claims.exp !== 'number' || claims.exp <= sec - 30) return null;
    if (typeof claims.nbf === 'number' && claims.nbf > sec + 30) return null;
    return typeof claims.email === 'string' && claims.email ? claims.email : null;
  } catch {
    return null;
  }
}
