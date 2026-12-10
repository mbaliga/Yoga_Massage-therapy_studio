// One place for everything that changes when Kris moves, re-prices or re-schedules.
// Nothing about her location or prices is hard-coded in the pages.

export const site = {
  name: 'Kris Health',
  domain: 'kris.health',
  email: 'hello@kris.health',
  instagram: 'https://instagram.com/',
  // Where in-person sessions happen right now. Change these three when she moves.
  location: {
    city: 'Hyderabad',
    country: 'India',
    timezone: 'Asia/Kolkata',
  },
  currency: 'EUR',
  draft: true, // shows the "placeholder copy" note; set false at launch
};

export type Format = 'in-person' | 'online';

export interface Offer {
  id: string;
  label: string;
  minutes: number;
  price: number;
  formats: Format[];
}

export interface Service {
  slug: 'yoga' | 'massage';
  name: string;
  line: string;
  offers: Offer[];
}

// Sample prices — Kris to set real ones.
export const services: Service[] = [
  {
    slug: 'yoga',
    name: 'Yoga',
    line: 'Private and small-group practice, on a mat near you or on a screen anywhere.',
    offers: [
      { id: 'yoga-private', label: 'Private class', minutes: 60, price: 65, formats: ['in-person', 'online'] },
      { id: 'yoga-group', label: 'Small group, up to 6', minutes: 75, price: 20, formats: ['in-person', 'online'] },
    ],
  },
  {
    slug: 'massage',
    name: 'Massage',
    line: 'Therapeutic massage for tight backs, tired legs and busy minds.',
    offers: [
      { id: 'massage-60', label: 'Full body', minutes: 60, price: 70, formats: ['in-person'] },
      { id: 'massage-90', label: 'Full body, unhurried', minutes: 90, price: 95, formats: ['in-person'] },
    ],
  },
];

// Weekly hours in Kris's own timezone. 1 = Monday … 7 = Sunday.
export const availability: Record<number, [string, string][]> = {
  1: [['08:00', '12:00'], ['16:00', '19:00']],
  2: [['08:00', '12:00']],
  3: [['08:00', '12:00'], ['16:00', '19:00']],
  4: [['08:00', '12:00']],
  5: [['08:00', '12:00'], ['16:00', '18:00']],
  6: [['09:00', '12:00']],
};

export const bookingWindowDays = 21;

export const money = (n: number) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: site.currency, maximumFractionDigits: 0 }).format(n);

// Clean URLs in production, flat .html files in the preview build.
const preview = typeof process !== 'undefined' && process.env?.PREVIEW === '1';
export const u = (path: string) => {
  if (!preview) return path;
  if (path === '/') return '/index.html';
  const [p, hash] = path.split('#');
  return p + '.html' + (hash ? '#' + hash : '');
};
