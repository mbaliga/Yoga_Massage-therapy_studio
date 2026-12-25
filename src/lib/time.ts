// Time zones without a library. Instants are milliseconds since 1970.

const parts = (tz: string, t: number) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date(t)).map((p) => [p.type, Number(p.value)]),
  );

/** How far `tz` is ahead of UTC at an instant, in ms. */
export function offset(tz: string, t: number): number {
  const p = parts(tz, t);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
}

/** Wall-clock time in `tz` to an instant. null when that time doesn't exist (clocks going forward). */
export function instant(tz: string, y: number, m: number, d: number, hh: number, mm: number): number | null {
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // Try the offsets on both sides of a clock change; the earlier instant wins when a time happens twice.
  const found = [offset(tz, wall - 864e5), offset(tz, wall + 864e5)]
    .map((o) => wall - o)
    .filter((t) => t + offset(tz, t) === wall);
  return found.length ? Math.min(...found) : null;
}

/** The calendar date in `tz` at an instant. */
export function dateIn(tz: string, t: number): { y: number; m: number; d: number } {
  const p = parts(tz, t);
  return { y: p.year, m: p.month, d: p.day };
}

/** yyyy-mm-dd in `tz`. */
export function dayKey(tz: string, t: number): string {
  const { y, m, d } = dateIn(tz, t);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "2026-12-24T10:00", as a datetime-local field gives it, read as wall-clock time in `tz`. */
export function fromLocalField(tz: string, value: string): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(value);
  if (!m) return null;
  const [y, mo, d, hh, mm] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate() || hh > 23 || mm > 59) return null;
  return instant(tz, y, mo, d, hh, mm);
}

export function validZone(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

/** "Thursday 24 December, 10:00" in `tz`. */
export function when(t: number, tz: string): string {
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(t));
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
  return `${date.replace(',', '')}, ${time}`;
}

/** "Asia/Kolkata" as people read it: "Kolkata time". */
export const zoneName = (tz: string) => (tz === 'UTC' ? 'UTC' : `${tz.split('/').pop()!.replace(/_/g, ' ')} time`);
