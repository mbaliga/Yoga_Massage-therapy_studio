# Putting kris.health online

Nothing here has been done yet. The steps are in order, and each one can wait for the next day.
You need Node 22.18 or newer on a computer, and this repository with `npm ci` run once.

## 1. Fill in the facts

Put Kris's answers ([FOR_KRIS.md](FOR_KRIS.md)) in `src/settings.ts`. Then:

```sh
npm run check:launch
```

It lists what is still missing. When nothing required is left, set `draft: false`.

## 2. Move the domain to Cloudflare

1. In Cloudflare, add `kris.health` (free plan). It gives you two nameservers.
2. In Porkbun, open the domain. Switch DNSSEC off if it is on, then replace the nameservers with those two.
3. Wait until Cloudflare calls the domain active. It can take a day.

## 3. Mail for the domain

In Cloudflare, open Email Routing, make the address Kris chose and forward it to Kris's inbox. Kris presses the link in the mail that Cloudflare sends. Test it from another address. To send from the same address, Kris also needs a "send as" setting in their own mail app.

## 4. Database, pictures and sign-in

Without this step the site works, but the forms open the visitor's mail app and `/admin` stays shut.

```sh
npx wrangler@4 login
npx wrangler@4 d1 create kris-health --jurisdiction eu
npx wrangler@4 r2 bucket create kris-health-media --jurisdiction eu
```

- The database keeps names and email addresses, so it is made in the EU. That can't be changed later.
- R2 holds journal pictures. Cloudflare asks for a payment card before it can be switched on, although small use is free. You can leave it out; the journal then takes text only.
- In `wrangler.jsonc`, put a comma after the `observability` line, take the slashes off the three lines under it and paste the database id. Add `"jurisdiction": "eu"` to the R2 line if you made the bucket that way.

Then make the tables:

```sh
npx wrangler@4 d1 migrations apply kris-health --remote
```

Sign-in for Kris, in Cloudflare's Zero Trust dashboard:

1. Choose a team name, which gives `https://TEAM.cloudflareaccess.com`.
2. Under Access, add a self-hosted application for `kris.health` with **two** paths: `admin` and `admin/*`.
3. Add one policy: allow, only Kris's email address (and yours, while you test). A code by email is the simplest way to sign in.
4. Copy the application's audience tag (AUD). Put it and the team address in `vars` in `wrangler.jsonc`.

The Worker checks Cloudflare's signature on every admin page as well, so a mistake here keeps people out and never lets them in.

## 5. Go live

```sh
npm run deploy
```

It checks the facts, builds, reads every finished page for anything unfinished, and only then puts the site online at `kris.health`.
To send `www.kris.health` there too, use Cloudflare's "Redirect from WWW to root" rule, and add a DNS record for it: type `AAAA`, name `www`, address `100::`, proxied.

## 6. Check it on a phone

1. Open `kris.health`: sky, two services, no marked gaps.
2. Switch between light and dark with the moon or sun.
3. Book a session with your own address. A thank-you page with a short code appears.
4. Open `/admin` in a private window. It asks you to sign in.
5. Sign in with an address that isn't allowed. You stay out.
6. Sign in as Kris would. Your request is there, at the right time for Kris's time zone.
7. Press Confirm, then "Write to them". Your mail app opens with the text ready.
8. Ask for the same time again on the booking page. It is no longer offered (only if weekly hours are set).
9. Under Time off, block an hour. It disappears from the booking page.
10. Under Journal, write an entry with a picture from the phone and put it on the site. It shows on the home page and in the journal.
11. Sign up for the letter. The address appears under Letter.
12. Delete your test request, entry and address.

## Good to know

- **The site sends no mail or alerts.** Kris has to look at `/admin` for new requests, once a day or so. A mail to Kris for each request would need one more Cloudflare setting and a small change.
- Requests are deleted by themselves (`keepDays` in `src/settings.ts`). The privacy page shows the same number.
- The privacy page describes what the site does. It isn't legal advice: read it once with the rules in mind of the country where Kris works.
- When Kris moves: change `place` in `src/settings.ts` and deploy. Bookings already made keep their exact moment; weekly hours follow the new time zone.
