# kris.health

Website for Kris Health — yoga and massage therapy, a journal and a free library.
Astro static site, deployed to Cloudflare (Workers static assets).

## Structure

| Page | File |
|---|---|
| Home | `src/pages/index.astro` |
| Yoga, Massage | `src/pages/yoga.astro`, `massage.astro` (shared layout `src/layouts/Service.astro`) |
| Journal | `src/pages/journal.astro`, posts in `src/content/journal/*.md` |
| Library | `src/pages/library.astro`, items in `src/data/library.ts` |
| Book | `src/pages/book.astro` |
| About, Privacy, 404 | `src/pages/` |

## Everyday edits

- **Location, timezone, email, prices, opening hours:** `src/site.ts`. Nothing else hard-codes them — change the city and timezone there when Kris moves.
- **New journal post:** add a `.md` file to `src/content/journal/` with `title`, `date`, `summary`, `theme`.
- **Library item:** add a line to `src/data/library.ts`. Leave `href` empty to show "Soon".
- **Launch:** set `draft: false` in `src/site.ts` and remove the `sample: true` posts.

## Run and deploy

```sh
npm install
npm run dev        # local preview
npm run build      # outputs ./dist
npm run deploy     # build + wrangler deploy (needs `npx wrangler login` once)
```

`PREVIEW=1 npm run build` produces flat `.html` files for previews.
`npm run single` writes `dist-single/kris-health.html`: the whole site in one self-contained file (pages switch in place).

## Domain: Porkbun → Cloudflare

1. Add `kris.health` as a site in Cloudflare (free plan) and copy the two nameservers it gives.
2. In Porkbun → Domain → Authoritative nameservers, replace Porkbun's with Cloudflare's. Wait for Cloudflare to show "Active".
3. Deploy (`npm run deploy`), then in the Worker's settings add custom domains `kris.health` and `www.kris.health`.
4. Email: Cloudflare Email Routing → forward `hello@kris.health` to Kris's inbox.
5. Optional, later: transfer the registration itself to Cloudflare (`.health` is supported; premium-priced names may not transfer).

## Not built yet (phase 2)

- Booking and newsletter currently hand off to email (`mailto:`). Next: a Cloudflare Worker + D1 for requests and sign-ups, Stripe (EUR) for payment, calendar sync.
- Shop checkout for apparel (EU print-on-demand) and paid downloads (merchant of record for EU VAT).
- Postpartum care — removed for now; can return as a third service in `src/site.ts`.
- `community.kris.health` — the opt-in practitioner directory and gig tool, as a separate app.
- Brand: the sky-and-clouds look, colours and type are a placeholder direction until Kris's mood board.
