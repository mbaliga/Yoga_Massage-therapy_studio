// Library items. `href` empty = not published yet (shows "Soon").
// Free items are the main way people join the weekly letter.
export type Kind = 'Playlist' | 'Recipe' | 'Practice' | 'Stickers' | 'Apparel';
export interface Item { kind: Kind; title: string; line: string; price: number | 0; href: string; action: string }

export const items: Item[] = [
  { kind: 'Playlist', title: 'Slow morning flow', line: '40 minutes of soft, wordless music for an unhurried practice.', price: 0, href: '', action: 'Listen' },
  { kind: 'Playlist', title: 'Lights low', line: 'Evening wind-down for stretching, a bath or a long massage.', price: 0, href: '', action: 'Listen' },
  { kind: 'Recipe', title: 'Golden milk', line: 'Turmeric, ginger and the pinch of pepper that matters.', price: 0, href: '/journal/golden-milk', action: 'Read' },
  { kind: 'Practice', title: 'Five-minute desk reset', line: 'A printable card of stretches for neck, wrists and lower back.', price: 0, href: '', action: 'Download' },
  { kind: 'Practice', title: 'Breath cards', line: 'Six breathing patterns, one per card, for phone or print.', price: 0, href: '', action: 'Download' },
  { kind: 'Stickers', title: 'Mat-day sticker set', line: 'Twelve hand-drawn stickers for messages and journals.', price: 0, href: '', action: 'Download' },
  { kind: 'Apparel', title: 'Practice tee', line: 'Soft organic cotton, printed to order and shipped within the EU.', price: 32, href: '', action: 'Buy' },
  { kind: 'Apparel', title: 'Canvas mat bag', line: 'Fits a mat, a bottle and a change of clothes.', price: 28, href: '', action: 'Buy' },
];
