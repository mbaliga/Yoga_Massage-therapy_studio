import type { Format, Hours, Offer, Service, Settings } from './types.ts';
import { dateIn, instant } from './time.ts';

export interface Choice {
  id: string;
  service: string;
  slug: string;
  label: string | null; // null when only the service is known
  minutes: number | null;
  price: number | null;
  formats: Format[];
  seats: number;
}

/** What can be booked: each confirmed offer, or the service itself while it has none. */
export function choices(services: Service[]): Choice[] {
  return services.flatMap<Choice>((s) =>
    s.offers?.length
      ? s.offers.map((o: Offer) => ({
          id: o.id, service: s.name, slug: s.slug, label: o.label, minutes: o.minutes,
          price: o.price, formats: o.formats, seats: Math.max(1, o.seats ?? 1),
        }))
      : [{ id: s.slug, service: s.name, slug: s.slug, label: null, minutes: null, price: null, formats: s.formats, seats: 1 }],
  );
}

export const choiceName = (c: Choice) => (c.label ? `${c.service}, ${c.label.charAt(0).toLowerCase()}${c.label.slice(1)}` : c.service);

const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** Every start time that Kris's weekly hours allow, as instants, soonest first. */
export function openTimes(o: { hours: Hours | null; timezone: string; booking: Settings['booking'] }, minutes: number | null, now: number): number[] {
  if (!o.hours || !minutes) return [];
  const { windowDays, noticeHours, stepMinutes } = o.booking;
  const today = dateIn(o.timezone, now);
  const out = new Set<number>();
  for (let i = 0; i < windowDays; i++) {
    const day = new Date(Date.UTC(today.y, today.m - 1, today.d + i));
    const weekday = (day.getUTCDay() || 7) as keyof Hours;
    for (const [from, to] of o.hours[weekday] ?? []) {
      for (let m = mins(from); m + minutes <= mins(to); m += stepMinutes) {
        const t = instant(o.timezone, day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), Math.floor(m / 60), m % 60);
        if (t !== null && t >= now + noticeHours * 36e5) out.add(t);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

export interface Taken { start: number; end: number; offer: string | null; format: string | null }

/** Start times still free next to what is already booked or blocked. The database makes the final check. */
export function freeTimes(times: number[], c: Choice, taken: Taken[], gapMinutes: number, format?: string): number[] {
  const len = (c.minutes ?? 0) * 6e4;
  const gap = gapMinutes * 6e4;
  return times.filter((start) => {
    const end = start + len;
    let sharing = 0;
    for (const t of taken) {
      const g = t.offer === null ? 0 : gap; // no travel gap around a time Kris blocked
      if (t.start >= end + g || t.end + g <= start) continue;
      const sameClass = c.seats > 1 && t.offer === c.id && t.start === start && (!format || t.format === format);
      if (!sameClass) return false;
      sharing++;
    }
    return sharing < c.seats;
  });
}
