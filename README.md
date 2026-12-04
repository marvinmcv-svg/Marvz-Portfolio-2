# Marvz Studio · Portfolio

A bird's-eye, draggable canvas of every website and app I've built. Visitors can open any project in a detail drawer and click through to the live site. The layout is inspired by agency "labs" portfolios.

It's static HTML, CSS and JS with no build step, so it deploys as-is. Cloudflare Pages is the intended host (see Deploy). `vercel.json` is still in the repo for the existing Vercel project; Pages ignores it and uses `_headers` instead.

## Run locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

## Edit content

The easy way is the admin page at **/admin** (https://marvz-portfolio-2.vercel.app/admin/). Sign in with a GitHub token and you can:

- add, edit, reorder and remove projects, in English and Spanish;
- upload a new thumbnail (any image: it's cropped to 16:10 and saved at the three sizes below);
- change the contact details (WhatsApp, email, Instagram, LinkedIn, GitHub) and the news ticker;
- edit everything as JSON for anything the forms don't cover (like the case-study list);
- preview unpublished changes on the real site, then publish.

Publishing makes one commit to this repo (content.js, the SEO blocks in index.html and any new images), so Vercel deploys it automatically and the admin tells you when it's live. Unpublished changes are kept in that browser until you publish or discard them.

**Token:** create a fine-grained token at GitHub → Settings → Developer settings → Fine-grained tokens, with access to only this repository and **Contents: Read and write**. It stays in your browser and is only sent to GitHub. Without a valid token the admin page can't read or change anything.

By hand, the content is in `content.js` (keep it valid JSON after the `=`):

- `config`: the WhatsApp number the "Start a project" funnel sends to (currently +591 77165787), plus optional email, Instagram, LinkedIn and GitHub links.
- `projects`: one entry per project (slug, name, sector, type, url, tagline, desc, langs, tags), with the Spanish text in its `es` block. The category in the index comes from the English sector: "Education" → Education; "SaaS", "AI", "Marketplace" or "Wellness" → Apps & SaaS; "Food" or "Hospitality" → Food & Hospitality; "Personal" → Portfolios; anything else → Brands & Business. `v` is the thumbnail version (the admin changes it when you upload a new image, so browsers don't show the old cached one).
- `caseStudies`: the slugs that have a case-study page.
- `ticker`: the scrolling news line at the bottom, in English and Spanish (the project count line is added automatically).

In `app.js`: `SERVICES` and `EXTRAS` (the choices in steps 01 and 02 of the funnel) and `UI` (other interface text, including the WhatsApp message wording).

The Pricing page is built by `pricing.js` (styles in `pricing.css`). It's a sales page for any business that takes bookings, orders, enrolments or enquiries (hotels, restaurants, travel agencies, schools, shops and more), with prices for six markets: the United States, Canada, Mexico, the United Kingdom, Europe (euro) and Australia. Prices follow each market, never bolivianos: visitors from anywhere else, Bolivia included, see US$. Visitors get their market from their time zone or browser language, can switch it, and the choice is remembered. `?market=uk` (or `us`, `ca`, `mx`, `eu`, `au`) opens a market directly, which is handy for ads. The research behind the prices is in `docs/pricing-research.md`. Everything you'd edit is at the top of `pricing.js`:

- `PRICING`: the base site and hourly rate in US$, and `slots`, the number of new projects you take each month (said in the final call to action).
- `MARKETS`: each market's currency and its factor. US$ prices are multiplied by the factor and rounded to clean numbers.
- `PACKAGES`: Presence, Full House and Flagship: an explicit price for each market, delivery time, what's included, the bonuses, the highlights and which case study each one links to.
- `ADDONS`: every build-your-own add-on, priced in US$ (`monthly` for recurring fees, `qty` for ones that can be added more than once). `popular: true` puts it on the "Popular" tab.
- `CARE`: the monthly care plans. `BONUSES`: the free bonuses and what each is worth.
- `CLIENTS`: the names in the "Trusted by" strip.
- `PT`: every other line of text (headline, the problem, the calculator, guarantees, comparison, how it works, FAQ), in English and Spanish.

The "bought separately" price and the savings percentage are worked out from the add-on prices, so they stay correct when you change a price.

Screenshots are in `assets/work/`: `<slug>.webp` (1440×900, used in the drawer), plus `<slug>-sm.webp` (800×500) and `<slug>-xs.webp` (480×300) for the canvas, where phones and high-density screens pick the right size. The admin makes all three for you. To add a project by hand instead, add the three images and a `projects` entry with the same `slug` in `content.js`, then run:

```bash
node scripts/seo.js
```

This rewrites the structured data and the crawlable project list in `index.html`, and updates `sitemap.xml`.

## Features

- An infinite, wrap-around canvas you can drag, scroll or move with the arrow keys. It has inertia and a gentle idle drift.
- A project index grouped by sector. Hovering a project highlights its tile, and clicking flies the canvas to it.
- A project drawer with prev/next buttons and deep links (`/#helibol`).
- A four-step "Start a project" funnel (what you need, details, about you, send). A phone mock-up previews the WhatsApp message live, and the last step opens WhatsApp with the message ready to send. A floating WhatsApp button opens the funnel too.
- A Pricing page (also at `/#pricing`) built to sell: the problem in numbers, a calculator of what middlemen (apps, booking sites, marketplaces) cost, three packages with bonuses and savings, four guarantees, a comparison with the alternatives, how it works, build your own with monthly care plans, a live quote in the visitor's currency that goes to WhatsApp, an FAQ, and a "claim a spot" button.
- An About overlay, a news ticker, and a List view.
- Responsive layout. Animations are reduced when the visitor has `prefers-reduced-motion` turned on.

## Case studies

Three projects have a full case study page: Haras La Alhambra, Fogo de Chão Ventura Sur and RestoBar OS. Each page is at `/work/<slug>/`, with a Spanish version at `/work/<slug>/es/`.

- The text for both languages is in the `CASES` list at the top of `scripts/case-studies.js`. Edit it there, then run:

  ```bash
  node scripts/case-studies.js
  node scripts/seo.js
  ```

  The first command rewrites the pages in `work/`, and the second adds them to `sitemap.xml`.
- Extra screenshots are in `assets/case/`, and the share images are `assets/case/<slug>-og.jpg`.
- On the main site, the case studies appear at the top of the List view, and as a "Read the case study" button in the project drawer. That button shows for the projects listed in `CASE_STUDIES` at the top of `app.js`.
- To add a case study, add an entry to `CASES` and its slug to `CASE_STUDIES`, then run both commands.

## Analytics

The Vercel Web Analytics loader (`/_vercel/insights/script.js`) is not included. Nothing is sent from the page. Page views can be turned on with no code: Cloudflare dashboard → **Workers & Pages** → this project → **Metrics** → **Enable** under Web Analytics. Cloudflare injects the beacon on the next deployment.

`window.va` is still defined as an in-memory queue so existing `va()` calls (and `tests/e2e.js`) do not throw. Those names are not delivered anywhere, including to Cloudflare Web Analytics:

| Event | When | Extra data |
| --- | --- | --- |
| Project Open | A project drawer opens | project |
| Live Site Click / Case Study Click | A link to the live site or a case study is clicked | project |
| Pricing Open | The Pricing overlay opens | from (header, hero, list, link, case-study) |
| Package Chosen / Add-on Added | A package or add-on is picked | package, market, from / addon |
| Calculator Used | The commission calculator is moved for the first time | — |
| Market Switch | The visitor changes the pricing market | to |
| Quote WhatsApp / Quote Copied | The pricing quote is sent or copied | package, total |
| Funnel Open | "Start a project" opens | from |
| Funnel Step | The visitor reaches step 2, 3 or 4 | step |
| Funnel WhatsApp | The funnel's "Send on WhatsApp" is clicked | service, budget |
| Language Switch | EN/ES is switched | to |
| Case Live Site / Case Pricing / Case Start Project | Buttons on a case study page | project |

Those names used to be Vercel custom events. They are only queued in the browser now, so a funnel comparison needs a separate analytics tool if you want it again.

## English and Spanish

The whole site, including the WhatsApp message, is in English and Spanish. Visitors whose browser is set to Spanish get Spanish automatically. Anyone can switch with the EN/ES button in the header, and the site remembers their choice.

- Share `https://marvz-portfolio.vercel.app/?lang=es` to open the Spanish version directly.
- Static page text is English in `index.html`. Elements opt in with `data-i18n="key"` (or `data-i18n-attr` for labels and placeholders), and the Spanish text for each key is in `i18n.js`.
- Project text and other script-written text are in `app.js`, as described above.
- If you change some English text in `index.html`, update the matching key in `i18n.js` too.

## SEO and sharing

- `assets/og.jpg` is the 1200×630 preview image shown when the link is shared on WhatsApp, iMessage, LinkedIn or X.
- `index.html` has a canonical URL, Open Graph and Twitter tags, and JSON-LD (the studio plus every project). It also has a `<noscript>` list of all projects, which search engines and visitors without JavaScript see.
- `robots.txt`, `sitemap.xml` and `site.webmanifest` (home-screen icons) are in the root.
- `_headers` (Cloudflare Pages) caches `/assets` for a week and adds the same security headers as `vercel.json`. Pages does not read `vercel.json`; that file stays so the current Vercel project is unchanged.
- If you move to a custom domain, replace `marvz-portfolio.vercel.app` in `index.html`, the case study pages under `work/`, `robots.txt`, `sitemap.xml`, `scripts/seo.js`, `scripts/case-studies.js` and `admin/seo-core.js`, then run `node scripts/seo.js` and `node scripts/case-studies.js`.

## Test

An end-to-end Playwright check runs the canvas, drawer, index, list view, About, Pricing, the case studies, the analytics events and the whole WhatsApp funnel on desktop, laptop, tablet and three phones. It then repeats the key flows in Spanish and switches between the two languages:

```bash
python3 -m http.server 4173 &
node tests/e2e.js            # MOTION=1 to run with animations on
```

Screenshots are saved to `tests/screenshots/`.

## Deploy

Cloudflare Pages, free plan, connected to this GitHub repo. No build step and no Pages Functions.

| Setting | Value |
| --- | --- |
| Framework preset | None |
| Build command | empty |
| Build output directory | `/` (repository root) |
| Production branch | `claude/gallant-ramanujan-83g9dq` |

Custom domains, both added on the Pages project (Cloudflare issues the certificates): `marvzstudio.com` as the primary hostname, and `marvzstudio.co.uk`. Both serve this same static site. Point DNS using the records Pages shows after each domain is added. There is no redirect between the two domains in the repo.

`vercel.json` is unchanged and unused by Pages. Publishing from `/admin` still commits to GitHub; Pages rebuilds that commit. The admin screen's wording still mentions Vercel.
