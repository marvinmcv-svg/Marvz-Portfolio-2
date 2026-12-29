# Marvz Studio site: notes for Claude

## Deploying: always ship to Cloudflare, on autopilot
The owner wants every finished change live on Cloudflare without being asked.

- Hosting: Cloudflare Pages project `marvz-portfolio-2` (marvzstudio.com, marvzstudio.co.uk, www.marvzstudio.com), connected to this GitHub repo. No build step.
- **Production branch: `claude/gallant-ramanujan-83g9dq`.** A push or merge there deploys to marvzstudio.com automatically.
- Every other branch gets an automatic preview build (`<hash>.marvz-portfolio-2.pages.dev`).
- Routine: work on a branch, run the tests, push, open a PR into `claude/gallant-ramanujan-83g9dq` and merge it, then confirm the production deployment reached `deploy:success` (Cloudflare API: `/accounts/{id}/pages/projects/marvz-portfolio-2/deployments`).
- D1 database `DB` (id `ef5a361e-fae4-4ae4-8c99-b6e8f929a7c3`): migrations in `migrations/` are additive. Apply new ones before merging code that needs them.

## Before shipping
```bash
python3 -m http.server 4173 &
node tests/home.e2e.js                   # home page, Terms, /projects/ canvas, 5 devices
node tests/marvin.e2e.js                 # /marvin/ site, 6 devices
node tests/e2e.js                        # /projects/ canvas and case studies
node tests/marvin.functions.test.mjs     # /api/book, /api/assistant
node tests/functions.test.mjs            # /api/lead, /api/speed
BASE_URL=https://marvzstudio.com node tests/marvin.e2e.js   # after deploy (bookings and AI are stubbed)
```

## Content
- `/` is the home page (`index.html`, `assets/home/`), built on the Elevated poster system with Marvz's own voice (Marvz red `#ff3831`, warm blacks, Bricolage Grotesque headlines, Geist body): a "Welcome to Marvz Studio" intro (once per visit, skipped with sessionStorage `marvz-intro`), a 4-slide hero carousel whose centre window scrolls through a real project homepage, stats, the problem story (the shop that reacts to each card), service scenes, case studies, the motion lab, the services playground (`playground.js`, Matter.js in `assets/vendor/`) with packages, the Marvin section (his photo, an orbit of projects, pinned GSAP scroll scene), process and the quote funnel. The AI receptionist (`marvin/rx.js`, styles in `assets/fx/rx.css`) floats bottom-right with WhatsApp above it. GSAP, ScrollTrigger and Lenis load from `marvin/vendor/`. Main action everywhere: "Get a quote on WhatsApp". Never copy Elevated's name, robot, clients or numbers here. Shared effects in `assets/fx/`: jumping-letter titles (`jump.js`, opt in with `data-jump` or `data-jump-auto` on `<body>`), the 4-step WhatsApp funnel (`wa-funnel.js`, drop in `<div data-wa-funnel>`) and tilt cards (`tilt.js`).
- Every other page uses the same poster look: `/projects/` through `styles.css` + `pricing.css` (light tokens plus a poster layer at the end), and `/marvin/`, `/work/`, `/services/`, `/scan/` through `assets/site/poster.css`, loaded after each page's own stylesheet by the generators (`scripts/marvin-site.js`, `scripts/case-studies.js`, `scripts/funnel.js`). Edit the generators, never the generated HTML.
- Hover roam: `assets/fx/roam.js` makes every `/assets/work/` thumbnail scroll through the project's homepage on hover, using `assets/work/<slug>-long.webp` (480px-wide strip of real scrolled frames, stitched; not a full-page screenshot, which leaves scroll-driven sections blank). Projects with a strip have `"long": 1` in `content.js`; `scripts/seo.js` writes the manifest `assets/work/long.js`.
- Admin: `/admin/` sits behind `functions/admin/_middleware.js` (username/password from the Pages secrets `ADMIN_USER`, `ADMIN_PASS`, cookie signed with `ADMIN_SECRET`). Never commit credentials. Publishing still needs a GitHub token, entered once per device.
- New projects: screenshot the live site at 1440×900, pick the most colourful frame that still shows the brand, save `<slug>.webp`, `-sm` (800×500) and `-xs` (480×300) in `assets/work/`, add the entry to `content.js` (EN + ES), then run `node scripts/seo.js`.
- The drag-around project canvas lives at `/projects/` (`projects/index.html`, `app.js`, `content.js`). `scripts/seo.js` and the admin write `projects/index.html`.
- `/terms/` holds the concept-work disclaimer. Keep it in sync with the footer note.
- `/marvin/` pages are generated: edit `marvin/kb.js`, then run `node scripts/marvin-site.js` and `node scripts/seo.js`.
- Copy style: direct, outcome-first, Hormozi value equation (see `docs/pricing-research.md`).
