// The library shows only things people can really open. Each item needs an `href`:
// a file in public/library/ (e.g. '/library/breath-cards.pdf') or a full https:// address.
//
// Example: { kind: 'Playlist', title: '…', line: '…', price: 0, href: 'https://…', action: 'Listen' },
export interface Item { kind: string; title: string; line: string; price: number; href: string; action: string }

export const items: Item[] = [];
