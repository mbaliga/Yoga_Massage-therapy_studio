# kris.health

The website of Kris Health: yoga and massage, a journal, a library and booking. An Astro site with a small Cloudflare Worker.

It is in **draft**: many facts are still open. The preview marks them with ◌, and the launch build refuses to run while a required one is missing.

- Questions for Kris: [docs/FOR_KRIS.md](docs/FOR_KRIS.md)
- Putting it online: [docs/LAUNCH.md](docs/LAUNCH.md)

## Everyday changes

- **Any fact about Kris** (place, time zone, prices, hours, email): `src/settings.ts`, and nowhere else. `null` means not confirmed: the page leaves it out.
- **Journal:** Kris writes at `/admin/journal`, with pictures. Or add a `.md` file to `src/content/journal/`:
  ```md
  ---
  title: The title
  date: 2027-01-15
  summary: One sentence for the list.
  tags: [Yoga]
  cover: { src: ./tree.jpg, alt: What the picture shows }
  ---
  Text. Pictures lie next to the file: ![What it shows](./cup.jpg)
  ```
- **Library:** add an item to `src/data/library.ts`. It needs a real link, or a file in `public/library/`.

## Commands

| | |
|---|---|
| `npm run dev` | the site while you work on it (without the Worker) |
| `npm test` | booking, times, sign-in, journal, launch check, colours |
| `npm run check:launch` | what is still missing |
| `npm run build` | builds `dist/`, draft or launch as the settings say |
| `npm run single` | the whole site in one file: `dist-single/kris-health.html` |
| `npm run deploy` | checks, builds and puts it online |

## How it fits together

| | |
|---|---|
| `src/pages`, `src/layouts`, `src/components` | the pages; `Gap.astro` marks what is missing, in draft only |
| `src/lib` | time zones, free times, Markdown, lists and feeds, the launch check. Shared by pages, browser and Worker |
| `worker/book.ts` | booking requests and letter sign-ups. One SQL statement both checks that a time is free and takes it |
| `worker/journal.ts` | adds entries from `/admin` to the built pages. If the database fails, the built page is served |
| `worker/admin.ts`, `worker/auth.ts` | Kris's side, behind Cloudflare Access; every request's signature is checked here too |
| `migrations` | the database tables |
| `drafts` | two example posts that an AI wrote. Not Kris's words, never built |

## Left for later

Payment, mail sent by the site, the shop, postpartum care (Madhav: not for now) and `community.kris.health`.
