import type { Settings } from './lib/types.ts';

// THE one file with facts about Kris. Every page, the booking Worker and the launch check read it.
//
//   null = not confirmed yet. Pages leave it out; the draft preview marks the gap.
//   `npm run check:launch` lists every null and what it changes.
//
// Only put something here that Kris has said. The questions are in docs/FOR_KRIS.md.

export const settings: Settings = {
  draft: true, // false = launch build. The build then refuses to run while a required fact is missing.

  name: 'Kris Health',
  nameConfirmed: false, // true once Kris has said yes to the name
  domain: 'kris.health',
  email: null, // the address people write to, once it really receives mail
  instagram: null, // full address of the profile
  responsible: null, // person or business legally responsible for the site, for the privacy page

  // Where in-person sessions happen. When Kris moves, change these and nothing else.
  place: { city: null, country: 'India', timezone: 'Asia/Kolkata' },
  placeConfirmed: false, // true once Kris has said the city, country and time zone are right

  currency: null, // 'EUR', 'INR', … needed as soon as one price is set

  services: [
    {
      slug: 'yoga',
      name: 'Yoga',
      line: 'With Kris, in person or online.',
      formats: ['in-person', 'online'],
      intro: null,
      // Example: { id: 'yoga-private', label: 'Private class', minutes: 60, price: null, formats: ['in-person', 'online'] }
      // Add `seats: 6` for a group class. price: null shows "Ask for the price".
      offers: null,
      faq: null,
    },
    {
      slug: 'massage',
      name: 'Massage',
      line: 'With Kris, in person.',
      formats: ['in-person'],
      intro: null,
      offers: null,
      faq: null,
    },
  ],

  // Weekly hours in the time zone above. 1 = Monday … 7 = Sunday.
  // Example: { 1: [['08:00', '12:00'], ['16:00', '19:00']], 6: [['09:00', '12:00']] }
  // null = people write which days and times suit them instead of picking one.
  hours: null,

  // How the booking form behaves (not shown as text anywhere).
  booking: {
    windowDays: 21, // how far ahead people can book
    noticeHours: 12, // the soonest someone can book from now
    stepMinutes: 30, // a start time every half hour
    gapMinutes: 0, // free time kept around each booking, for travel or rest
  },

  cancellation: null, // one or two sentences, exactly as they should read
  homeVisits: null, // one sentence, only if Kris visits people at home

  about: { story: null, training: null }, // training: ['Certificate, school, year', …]
  letterRhythm: null, // e.g. 'Once a month.' Only what Kris will keep up.

  keepDays: 90, // booking requests are deleted this many days after the session (or after they arrive)
};
