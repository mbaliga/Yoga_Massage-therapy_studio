// The shape of src/settings.ts. `null` always means "Kris hasn't confirmed this yet".

export type Format = 'in-person' | 'online';
export type Slug = 'yoga' | 'massage';
export type Hours = Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, [from: string, to: string][]>>;

export interface Offer {
  id: string; // used in links, e.g. /book#yoga-private: lower-case letters, digits and dashes
  label: string;
  minutes: number;
  price: number | null;
  formats: Format[];
  seats?: number; // how many people can book the same time; 1 when left out
}

export interface Service {
  slug: Slug;
  name: string;
  line: string;
  formats: Format[];
  intro: string | null; // Kris's own words about how a session goes
  offers: Offer[] | null;
  faq: [question: string, answer: string][] | null;
}

export interface Settings {
  draft: boolean;
  name: string;
  nameConfirmed: boolean;
  domain: string;
  email: string | null;
  instagram: string | null;
  responsible: string | null;
  place: { city: string | null; country: string | null; timezone: string };
  placeConfirmed: boolean;
  currency: string | null;
  services: Service[];
  hours: Hours | null;
  booking: { windowDays: number; noticeHours: number; stepMinutes: number; gapMinutes: number };
  cancellation: string | null;
  homeVisits: string | null;
  about: { story: string | null; training: string[] | null };
  letterRhythm: string | null;
  keepDays: number;
}
