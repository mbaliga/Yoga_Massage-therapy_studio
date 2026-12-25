// Writes the brand starters from src/settings.ts: node brand/make.mjs
// Facts that aren't confirmed yet show as ◌, so nothing here goes to a printer by accident.
import { writeFileSync } from 'node:fs';
import { settings as s } from '../src/settings.ts';
import { esc } from '../src/lib/text.ts';

const gap = (value, what) => (value ? esc(value) : `◌ ${what}`);
const serif = `'Fraunces Variable', Fraunces, Georgia, serif`;
const sans = `Figtree, 'Helvetica Neue', Arial, sans-serif`;
const ink = '#1f2d44', mute = '#46556b', blue = '#2b62ab';

// The same noise as the site's sky, so it is a sky and not a drawing of clouds.
const sky = (w, h, id) => `<defs>
    <linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#94c1f0"/><stop offset=".72" stop-color="#d6e8fa"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
    <linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
    <mask id="${id}m"><rect width="${w}" height="${h}" fill="url(#${id}b)"/></mask>
    <filter id="${id}f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${(1.7 / w).toFixed(5)} ${(3.2 / h).toFixed(5)}" numOctaves="5" seed="23"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  3.2 0 0 0 -1.7"/></filter>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#${id}a)"/>
  <g mask="url(#${id}m)"><rect width="${w}" height="${h}" filter="url(#${id}f)" opacity=".75"/></g>`;

const word = (x, y, size, fill = ink, anchor = 'middle') => `<text x="${x}" y="${y}" font-family="${serif}" font-weight="300" font-size="${size}" text-anchor="${anchor}" fill="${fill}">${esc(s.name)}</text>`;

const files = {
  'wordmark.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160" role="img" aria-label="${esc(s.name)}">\n  ${word(320, 108, 104)}\n</svg>\n`,
  'wordmark-white.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160" role="img" aria-label="${esc(s.name)}">\n  ${word(320, 108, 104, '#ffffff')}\n</svg>\n`,
  // 85 × 55 mm with 3 mm around it to cut off: 91 × 61 mm, drawn at 10 units a millimetre.
  'visiting-card-front.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="91mm" height="61mm" viewBox="0 0 910 610">\n  ${sky(910, 610, 'v')}\n  ${word(455, 318, 92)}\n</svg>\n`,
  'visiting-card-back.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="91mm" height="61mm" viewBox="0 0 910 610">
  <rect width="910" height="610" fill="#ffffff"/>
  <g font-family="${sans}" font-size="30" fill="${ink}">
    <text x="100" y="150" font-family="${serif}" font-weight="300" font-size="48">Kris</text>
    <text x="100" y="196" fill="${mute}">Yoga and massage</text>
    <text x="100" y="400">${esc(s.domain)}</text>
    <text x="100" y="446">${gap(s.email, 'email')}</text>
    <text x="100" y="492">◌ phone, if you want it here</text>
  </g>
</svg>\n`,
  'mail-header.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="300" viewBox="0 0 1200 300">\n  ${sky(1200, 300, 'h')}\n  ${word(600, 172, 72)}\n</svg>\n`,
  'email-signature.html': `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Email signature</title></head>
<body>
<!-- Open this page, select the lines below and paste them into the signature box of the mail app. Text only, so it never arrives as a missing picture. -->
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">
  <tr><td style="padding:0 0 2px;font:20px/1.3 Georgia,serif;color:${ink}">Kris</td></tr>
  <tr><td style="padding:0 0 10px;font:14px/1.5 Arial,sans-serif;color:${mute}">${esc(s.name)}. Yoga and massage</td></tr>
  <tr><td style="padding:10px 0 0;border-top:2px solid #a9cdf2;font:14px/1.6 Arial,sans-serif;color:${mute}"><a href="https://${esc(s.domain)}" style="color:${blue};text-decoration:none">${esc(s.domain)}</a><br>${gap(s.email, 'email')}<br>${s.place.city ? esc([s.place.city, s.place.country].filter(Boolean).join(', ')) : '◌ city'}</td></tr>
</table>
</body></html>
`,
};
for (const [name, text] of Object.entries(files)) writeFileSync(new URL(name, import.meta.url), text);
console.log(Object.keys(files).join('\n'));
