import { esc } from './text.ts';

// The small part of Markdown that the write page offers: paragraphs, **bold**, *italic*, [links](https://…),
// - lists, 1. lists, ## headings, > quotes and ![what it shows](/media/…) pictures.
// Everything is escaped first, so nothing typed into a post can become markup or script.

const safeHref = (h: string) => /^(https?:\/\/|mailto:|\/(?!\/))[^\s"<>]*$/i.test(h);
const safeImg = (h: string) => /^\/media\/[a-z0-9]+\.(jpg|png|webp)$/.test(h);

export function inline(raw: string): string {
  return esc(raw)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (all, text, href) => (safeHref(href.replace(/&amp;/g, '&')) ? `<a href="${href}">${text}</a>` : all))
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?! )([^*\n]*[^*\s])\*(?![*\w])/g, '$1<em>$2</em>');
}

const IMG = /^!\[([^\]\n]*)\]\(([^)\s]+)\)$/;

export function markdown(src: string): string {
  const blocks = src.replace(/\r\n?/g, '\n').trim().split(/\n{2,}/);
  const out: string[] = [];
  for (const block of blocks) {
    if (!block.trim()) continue;
    // A picture on its own line is its own block, even without empty lines around it.
    let text: string[] = [];
    const flush = () => { if (text.length) out.push(textBlock(text)); text = []; };
    for (const line of block.split('\n')) {
      const img = IMG.exec(line.trim());
      if (!img) { text.push(line); continue; }
      flush();
      if (safeImg(img[2])) out.push(`<p class="pic"><img src="${img[2]}" alt="${esc(img[1])}" loading="lazy" decoding="async"></p>`);
    }
    flush();
  }
  return out.join('\n');
}

function textBlock(lines: string[]): string {
  if (lines.every((l) => /^\s*[-*] /.test(l))) return `<ul>${lines.map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ''))}</li>`).join('')}</ul>`;
  if (lines.every((l) => /^\s*\d+[.)] /.test(l))) return `<ol>${lines.map((l) => `<li>${inline(l.replace(/^\s*\d+[.)] /, ''))}</li>`).join('')}</ol>`;
  if (lines.every((l) => /^> ?/.test(l))) return `<blockquote><p>${lines.map((l) => inline(l.replace(/^> ?/, ''))).join('<br>')}</p></blockquote>`;
  const h = /^#{1,3} (.+)$/.exec(lines[0]);
  if (h) return `<h2>${inline(h[1])}</h2>${lines.length > 1 ? '\n' + textBlock(lines.slice(1)) : ''}`;
  return `<p>${lines.map(inline).join('<br>')}</p>`;
}

/** Pictures in a post that have no description. */
export const picturesWithoutText = (src: string) =>
  [...src.matchAll(/!\[([^\]\n]*)\]\([^)\s]+\)/g)].filter((m) => !m[1].trim()).length;

export const picturesIn = (src: string) => [...src.matchAll(/\/media\/([a-z0-9]+\.(?:jpg|png|webp))/g)].map((m) => m[1]);

/** The first words of a post, for lists and search results. */
export function firstWords(src: string, max = 150): string {
  const t = src.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*#>]/g, '').replace(/^\s*(-|\d+[.)]) /gm, '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return t.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:.]$/, '') + '…';
}
