import type { Settings } from '../../src/lib/types.ts';

// Made-up answers, to test the site as it looks once every fact is filled in. Nothing here is about Kris,
// and scripts/build.mjs never lets a build with these reach a deploy.
export const settings: Settings = {
  draft: false,
  name: 'Test Studio', nameConfirmed: true, domain: 'kris.health',
  email: 'test@example.org', instagram: 'https://www.instagram.com/example/', responsible: 'Example Person',
  place: { city: 'Testville', country: 'Portugal', timezone: 'Europe/Lisbon' }, placeConfirmed: true,
  currency: 'EUR',
  services: [
    {
      slug: 'yoga', name: 'Yoga', line: 'A made-up line about yoga.', formats: ['in-person', 'online'],
      intro: 'First made-up paragraph.\n\nSecond made-up paragraph.',
      offers: [
        { id: 'yoga-private', label: 'Private class', minutes: 60, price: 10, formats: ['in-person', 'online'] },
        { id: 'yoga-group', label: 'Small group', minutes: 60, price: null, formats: ['online'], seats: 2 },
      ],
      faq: [['A made-up question?', 'A made-up answer.']],
    },
    {
      slug: 'massage', name: 'Massage', line: 'A made-up line about massage.', formats: ['in-person'], intro: 'Made-up words.',
      offers: [{ id: 'massage-90', label: 'Long', minutes: 90, price: 20, formats: ['in-person'] }], faq: null,
    },
  ],
  hours: { 1: [['08:00', '12:00']], 2: [['08:00', '12:00']], 3: [['08:00', '12:00']], 4: [['08:00', '12:00']], 5: [['08:00', '12:00']], 6: [['08:00', '12:00']], 7: [['01:00', '04:00']] },
  booking: { windowDays: 21, noticeHours: 12, stepMinutes: 30, gapMinutes: 0 },
  cancellation: 'A made-up sentence about cancelling.',
  homeVisits: 'A made-up sentence about home visits.',
  about: { story: 'A made-up story.', training: ['Made-up course, 2001'] },
  letterRhythm: 'Now and then.',
  keepDays: 90,
};
