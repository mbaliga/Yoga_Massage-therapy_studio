import type { D1 } from './types.ts';

// Counts attempts per visitor without keeping their address: only a salted hash, and the salt is random and short-lived.

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** IPv6 visitors usually have a whole /64 to themselves, so that is what gets counted. */
export function network(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [left, right = ''] = ip.toLowerCase().split('::');
  const a = left ? left.split(':') : [];
  const b = ip.includes('::') && right ? right.split(':') : [];
  const full = ip.includes('::') ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a;
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

async function saltFor(db: D1, day: string): Promise<string> {
  const fresh = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  await db.prepare('INSERT INTO salt (day, value) VALUES (?1, ?2) ON CONFLICT (day) DO NOTHING').bind(day, fresh).run();
  return (await db.prepare('SELECT value FROM salt WHERE day = ?1').bind(day).first<{ value: string }>())!.value;
}

/** Counts this attempt. false once there were more than `max` in the current hour. */
export async function allowed(db: D1, kind: string, ip: string, max: number, now: number): Promise<boolean> {
  const hour = Math.floor(now / 36e5);
  const salt = await saltFor(db, new Date(now).toISOString().slice(0, 10));
  const key = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${kind}|${hour}|${network(ip)}`)));
  const row = await db
    .prepare('INSERT INTO rate (key, n, expires) VALUES (?1, 1, ?2) ON CONFLICT (key) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(key, (hour + 1) * 36e5)
    .first<{ n: number }>();
  return (row?.n ?? 1) <= max;
}
