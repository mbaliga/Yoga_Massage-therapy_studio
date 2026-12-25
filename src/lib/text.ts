export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function money(n: number, currency: string): string {
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);
}

/** The price as shown: never a guess. */
export const priceText = (price: number | null, currency: string | null) =>
  price === null || !currency ? 'Ask for the price' : price === 0 ? 'Free' : money(price, currency);

export const formatName = (f: string) => (f === 'online' ? 'Online' : 'In person');

/** "In person or online" */
export const formatsText = (formats: string[]) => {
  const s = formats.map(formatName).join(' or ');
  return s.replace(/ or O/g, ' or o').replace(/ or I/g, ' or i');
};

export function mailto(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
}

export function slugify(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
}
