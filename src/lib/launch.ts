import type { Settings } from './types.ts';
import { choices } from './slots.ts';
import { validZone } from './time.ts';

export interface Report {
  wrong: string[]; // mistakes: no build at all until they are fixed
  required: string[]; // must be there before launch
  later: string[]; // the site works without it, and leaves it out
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;

/** What stands between these settings and a launch. */
export function check(s: Settings): Report {
  const wrong: string[] = [], required: string[] = [], later: string[] = [];

  if (!s.nameConfirmed) required.push(`name: Kris says yes to “${s.name}” (then set nameConfirmed: true)`);
  if (!s.email) required.push('email: the address people write to, tested by sending it a mail');
  if (!s.responsible) required.push('responsible: who is legally responsible for the site (shown on the privacy page)');
  if (!s.place.city) required.push('place.city: where Kris works now');
  if (!s.placeConfirmed) required.push(`place: Kris confirms the place and time zone, now ${[s.place.city, s.place.country, s.place.timezone].filter(Boolean).join(', ')} (then set placeConfirmed: true)`);

  if (!s.hours) later.push('hours: until then people write which times suit them');
  for (const v of s.services) {
    if (!v.offers?.length) later.push(`${v.slug}.offers: which sessions, how long, what price. Until then people book “${v.name}” and ask`);
    else if (v.offers.some((o) => o.price === null)) later.push(`${v.slug}: some prices are open and show “Ask for the price”`);
    if (!v.intro) later.push(`${v.slug}.intro: Kris’s own words about a session`);
    if (!v.faq?.length) later.push(`${v.slug}.faq: questions people ask, with Kris’s answers`);
  }
  if (!s.about.story) later.push('about.story: Kris’s story');
  if (!s.about.training) later.push('about.training: certificates');
  if (!s.cancellation) later.push('cancellation: the rule, if there is one');
  if (!s.homeVisits) later.push('homeVisits: only if Kris visits people at home');
  if (!s.instagram) later.push('instagram: the profile’s address');
  if (!s.letterRhythm) later.push('letterRhythm: how often the letter goes out');

  if (!validZone(s.place.timezone)) wrong.push(`place.timezone “${s.place.timezone}” isn’t a time zone name like Europe/Lisbon`);
  if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email)) wrong.push('email doesn’t look like an address');
  if (s.instagram && !/^https:\/\/(www\.)?instagram\.com\/[^/\s]+\/?$/.test(s.instagram)) wrong.push('instagram must be the full address of a profile');
  if (!(s.keepDays >= 1)) wrong.push('keepDays must be at least 1');
  const { windowDays, noticeHours, stepMinutes, gapMinutes } = s.booking;
  if (!(windowDays >= 1 && windowDays <= 120 && noticeHours >= 0 && stepMinutes >= 5 && gapMinutes >= 0)) wrong.push('booking has a number that can’t work');
  const all = choices(s.services);
  if (new Set(all.map((c) => c.id)).size !== all.length) wrong.push('two sessions have the same id');
  for (const c of all) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id)) wrong.push(`the id “${c.id}” may only have small letters, digits and single dashes`);
    if (!c.formats.length) wrong.push(`“${c.id}” has no way to meet`);
    if (c.minutes !== null && !(c.minutes > 0)) wrong.push(`“${c.id}” has no length`);
    if (c.price !== null && !s.currency) wrong.push(`“${c.id}” has a price but there is no currency`);
  }
  if (s.currency && !/^[A-Z]{3}$/.test(s.currency)) wrong.push('currency must be three capitals, like EUR');
  for (const [day, spans] of Object.entries(s.hours ?? {}))
    for (const [from, to] of spans ?? []) if (!TIME.test(from) || !TIME.test(to) || from >= to) wrong.push(`hours on day ${day}: ${from} to ${to} can’t be right`);
  return { wrong, required, later };
}
