# Daily Wisdom — Daily Quotes Website

## What this project is
A daily-quote website focused on life improvement, happiness, success, wealth, finance, health & fitness, and overall wellbeing. One quote is added per day by the owner (Parmeet). The goal is to **grow an audience**, so shareability is a first-class feature, not an afterthought.

- **Owner GitHub account:** https://github.com/psparmeet14
- **Repo name:** daily-quotes (create under psparmeet14)
- **Hosting:** GitHub Pages, auto-deployed via GitHub Actions on every push to `main`
- **Live URL (canonical):** https://www.dailywisdom365.com/ — custom domain, served at the root. The apex `dailywisdom365.com` and the old `psparmeet14.github.io/daily-quotes` URL both 301-redirect here. The domain is set in the repo's Pages settings AND in the `CNAME` file at the repo root; keep both, and always use the www domain in OG tags, canonical links, and generated share pages.

## Core product behavior
1. **Default view = today's quote.** Large, elegant typography. Shows today's date and a live-updating time.
2. **Archive page** — all past quotes, newest first, as a clean card grid (date, quote preview, like count).
3. **Random button** — loads a random past quote with a smooth transition.
4. **Optional image per quote** — displayed tastefully below/beside the quote when present.
5. **Optional description** — 2–3 sentence reflection under the quote in smaller muted text.
6. **Like/heart button** per quote with live count (backend: Supabase, see below).
7. **Per-quote shareable URLs** — e.g. `?date=2026-07-11` or `#2026-07-11`. Every quote must be individually linkable.
8. **Open Graph / Twitter Card meta tags** — when a quote link is shared on LinkedIn/X, it must unfurl into a rich preview card (quote text + image). This is the primary growth mechanism. Note: since this is a static SPA reading JSON, per-quote OG tags require either pre-generated static pages per quote (preferred — generate them in the GitHub Actions build step) or a default site-wide card as fallback in Phase 1.
9. **Quote numbering** — display "Quote #N" to signal consistency/streak.
10. **Edge case:** if no quote exists for today's date, show the most recent quote instead of an empty page.
11. **Search** — a box above the archive (also the header icon and the `/` key) filters quotes as the reader types, over quote text, author, themes and reflection. Shareable as `?q=<text>`. Client-side only: it searches the already-loaded quotes, so it needs no backend or library and can never show a queued quote. One filter at a time, as with themes and authors: a search replaces them. Matching lives in `js/search.js` (no DOM; run `npm run test:search` after changing it). Its `CONCEPTS` list maps everyday words ("stress", "motivation") to the 14 themes; extend it when a reasonable search finds nothing.

## Architecture decisions (already made — do not revisit)
- **No database for quotes.** Quotes live in `data/quotes.json` in the repo, version-controlled.
- **No CMS / admin panel.** Quotes are added via Claude Code (see daily workflow below).
- **Frontend:** Keep it simple — vanilla HTML/CSS/JS is fine; a lightweight build step is acceptable if it enables per-quote OG pages. No heavy frameworks.
- **Likes backend:** Supabase free tier. One table: `likes (quote_id text primary key, count int)`. Increment via an atomic Postgres function exposed through Supabase's REST API. Enable Row Level Security: anonymous users can only call the increment function and read counts. Use a localStorage flag to prevent repeat likes from the same browser (good enough; don't over-engineer).
- **Analytics:** Add a lightweight analytics script (Plausible/Umami preferred, GA acceptable). Likes measure per-quote engagement; analytics measures traffic and sources.

## Quote data schema (`data/quotes.json`)
```json
[
  {
    "id": "2026-07-11",
    "date": "2026-07-11",
    "quote": "The obstacle is the way.",
    "author": "Marcus Aurelius",
    "person": "Marcus Aurelius",
    "description": "Optional 2–3 sentence reflection.",
    "image": "images/2026-07-11.jpg",
    "tags": ["stoicism", "mindset"]
  }
]
```
- `id` = date (YYYY-MM-DD). Guarantees uniqueness and natural ordering.
- `description` and `image` are optional (omit or null).
- `tags` is a **controlled vocabulary** — exactly two per quote, drawn only from this set of 14:
  `stoicism` `discipline` `persistence` `purpose` `time` `wealth` `health` `knowledge` `humility` `courage` `kindness` `action` `attention` `character`
  These drive tag filtering on the site, so they must stay a small, shared vocabulary. Free-form tags were retired in Sept 2026: 118 one-off tags across 67 quotes meant 59% were used exactly once and filtering by them returned a single result. Do not invent a new tag to fit a quote — pick the two closest from the set. Adding a 15th theme is a deliberate decision, not a side effect of an add; `npm run check:dupes` fails on anything off-vocabulary.
- `person` is **required** — the plain name of who said or wrote it, separate from the `author` citation shown on the page. It drives the archive's A–Z author filter (indexed by surname) and the `?author=<slug>` links. Rules:
  - Reuse the exact spelling already in the file for a returning author ("J. Krishnamurti", "14th Dalai Lama", "Søren Kierkegaard"). `check:dupes` fails if one person appears under two spellings.
  - "Attributed to X" → `person` is X; the citation keeps the caveat.
  - Misattributed → the real author (Goldsmith, not Confucius), or `null` if unknown. Never the famous name the line was pinned on; `check:dupes` fails if the citation says "misattributed to" the same person.
  - No known author (proverbs, debunked lines, paraphrases) → `null`, which lists it under "Unknown origin".
  - Scripture → the speaker (the Golden Rule, Matthew 7:12, is "Jesus"). A line someone published but did not originate → the originator (Seven Social Sins → Frederick Lewis Donaldson).
  - If a new name sorts wrongly under the last-word surname rule (titles, "of" names, Vietnamese/Chinese order), add it to `SORT_AS` in `js/app.js`.
- `source` is optional for hand-added quotes and **required** for weekly-batch quotes: the URL of the text the quote was matched against word for word. It shows in the review pull request so the owner can spot-check.
- `simple` and `example` are **required** for weekly-batch quotes (optional on older ones): what the quote means in words a twelve-year-old knows (max 200 characters), and one ordinary situation that shows it (max 160). They fill slide 2 of the Instagram post. They must be true to the passage around the quote and make no claim that needs a source; limits live in `plainProblems` in `scripts/lib/voices.mjs`. A day without them gets no Instagram post.
- Images live in `/images`, named by date, compressed to under ~200KB before commit.

## Repo structure
```
daily-quotes/
├── CLAUDE.md
├── CNAME               # Custom domain (www.dailywisdom365.com) — do not delete
├── robots.txt          # Points search engines to sitemap.xml (built in CI)
├── index.html          # Today's quote (default)
├── archive.html        # All quotes
├── css/style.css
├── js/app.js
├── js/search.js        # Search matching and ranking, no DOM (tests: scripts/search.test.mjs)
├── data/quotes.json
├── data/philosophers.json   # The 100 philosophers the weekly batch draws from
├── data/modern-voices.json  # The modern people it draws from, with sources and lines that aren't theirs
├── images/
├── package.json        # Build-time devDeps only (satori, resvg) — zero runtime deps
├── supabase/           # schema.sql (likes), timers.sql (on-time triggers); pasted into the Supabase SQL editor by hand
├── scripts/            # Build scripts, fonts, and the queue scripts (pick/schedule/check-batch/queue-status)
├── .claude/skills/weekly-batch/SKILL.md   # The weekly batch procedure
└── .github/workflows/  # deploy.yml, quote-batch.yml (checks + review PR), queue-alert.yml, instagram.yml
```

## Pages, sitemap and icon
- `/q/<date>.html` and `/t/<theme>.html` are the real `index.html` / `archive.html` with that page's title, share tags, canonical address and text written in by `scripts/lib/page-shell.mjs`; `js/app.js` opens on the quote or theme in the address. **They must not redirect:** they did until Jan 2027, and Google does not list pages that redirect. They use `<base href="/">`, so keep links in the templates relative to the site root. The build stops if a template change breaks a replacement.
- `scripts/build-sitemap.mjs` writes `sitemap.xml` (gitignored, built in CI after the release filter, so it never lists a queued quote). `robots.txt` points to it.
- `favicon.svg`, `favicon.png` and `apple-touch-icon.png` are the gold quotation mark from the Instagram profile picture. Both footers link to Instagram and Facebook.

## Open Graph share cards
Each per-quote page (`/q/<date>.html`, from `scripts/build-og.mjs`) points its `og:image` at a per-quote **share card** — a 1200×630 PNG rendered from the quote text by `scripts/build-og-image.mjs` (satori → resvg, Newsreader serif on the brand background, text only, no photo). Cards land in `/q/img/<date>.png` (gitignored, built in CI). These are build-time devDependencies; the deployed site has **no runtime dependencies**. CI runs `npm ci` before the build scripts. Card design/typography lives entirely in `build-og-image.mjs`.

## Instagram (@thedailywisdom365)
Each day's quote is also posted as a four-slide carousel: the quote, "In simple words" (`simple` + `example`), "Behind the quote" (`description`), and the source.
- `scripts/build-instagram.mjs` draws 1080x1350 JPEGs into `/ig/<date>-<1..4>.jpg` during the deploy (gitignored; only the last 3 released days). Instagram fetches them from the live site. `--check` confirms every quote fits.
- `.github/workflows/instagram.yml` runs `scripts/post-instagram.mjs`, started by Supabase at 08:00 IST (see Timing). Its own crons are backups that post only from 08:00 on, and only if the quote is not up yet. It posts through Meta's official API with the `INSTAGRAM_TOKEN` repository secret, a non-expiring system-user token from the "Daily Wisdom Poster" Meta app. **Never print the token, put it in a URL, or commit it.**
- **No double posts:** the caption carries "Quote No. N", and the poster skips a number it finds in a recent caption. Don't remove that line from captions.
- The schedule stays idle until a first post is made with **Run workflow**. "check" there, or pushing a change to the poster, tests everything without publishing.
- Captions, alt text and the handle live in `scripts/lib/instagram.mjs`; run `npm run test:instagram` after changing it.

## Timing
GitHub starts its own scheduled runs 4–9 hours late in this repo, so its crons are only a fallback. `supabase/timers.sql` makes Supabase (pg_cron + pg_net) ask GitHub for each run at the right moment: website at 00:00 IST, Instagram at 08:00 with a retry at 08:30. The GitHub token it uses lives only in Supabase Vault as `github_actions_token` (fine-grained, this repo, Actions read/write; it expires, after which everything falls back to being late). When adding a timed job, add it there too.

## Design
The visual design was produced with Claude Design and is available in the `/design-reference` folder (if present). Match it faithfully: calm, premium, editorial aesthetic — warm off-white background, deep charcoal text, one muted accent (gold or sage), large serif quote typography, dark mode support, mobile-first. The quote is the hero; no clutter.

## Daily workflow (the most important UX in this repo)
The owner adds a quote by telling Claude Code something like:
> "Add today's quote: '<quote>' — <author>. Description: <text>. Image: <path or none>."

Claude Code must then:
1. Append the entry to `data/quotes.json` (validate JSON, ensure no duplicate date, set `person` per the rules above), then run `npm run check:dupes` to be sure the quote itself has not already been used. It catches punctuation and case variants, one quote contained in another, variant translations, and the same passage cited twice — none of which a date check would see. Treat DUPLICATE as blocking and SIMILAR as worth a look.
2. If an image is provided, copy it to `/images/<date>.<ext>` and compress/resize if large.
3. Regenerate any per-quote OG pages if that build step exists.
4. Commit with message `Add quote for <date>` and push to `main`.
5. Confirm the deploy triggered.

Keep this workflow to a single message from the owner. Never require multiple back-and-forth steps for a routine daily add.

### Scheduling ahead (batch adds)
The owner may send several quotes at once to cover upcoming days. Append them all to `data/quotes.json` with their future dates (same validation as a daily add), commit once as `Queue quotes for <first-date> to <last-date>`, and push. The deployed site never reveals a quote early: `scripts/filter-released.mjs` drops future-dated entries at build time (so they're absent from the served JSON, the archive, Random, and `/q/` OG pages), and a daily cron in `deploy.yml` (18:30 UTC = midnight IST) redeploys so each quote goes live on its own day. Local preview shows the full queue — it reads the unfiltered repo file.

### Weekly batch (automated, three modern and four classic)
From 22 Oct 2026 the remaining days of the cycle are filled by a weekly pipeline instead of hand-prepared quotes. The owner's only job is to review and merge a pull request.
1. **Sunday, 10:00 IST** — a Claude cloud routine runs the `weekly-batch` skill (`.claude/skills/weekly-batch/SKILL.md`). It skips if a batch PR is still open or 8+ days are already queued.
2. It picks 3 modern people from `data/modern-voices.json` and 4 philosophers from `data/philosophers.json` (`scripts/pick-voices.mjs`: least-quoted first, random among equals, nobody within 21 days of their last quote), verifies one quote each **word for word against a fetched original source** (modern people on the site that published them, philosophers in public-domain texts), writes descriptions in the house voice and the plain-words text for Instagram, and schedules them with `scripts/schedule-batch.mjs` (next empty dates, modern and classic taking turns, no theme repeated on consecutive days).
   - **Quotes must be plain and short, whoever said them** (since 24 Dec 2026, because long passages from old translations read as too complex): modern English, aim for 25 words; over 35 words, over 220 characters, or old wording ("thou", "hath") is refused by both `schedule-batch.mjs` and the PR check. These limits, and the 3-to-4 mix (`MODERN_PER_WEEK`), live in `scripts/lib/voices.mjs`.
   - **Modern quotes are in copyright:** one or two sentences with the work and year, at most two quotes from any one book or talk across the site, never lyrics, poems, film or advertising lines.
3. It pushes a branch with one commit, `Queue quotes for <first> to <last>`. The **Check queued quotes** workflow runs `check:dupes` and `scripts/check-batch.mjs` (only additions, contiguous dates, every quote has a source and passes the length and plain-English limits) and opens the PR with each quote, citation, source link and description laid out for phone review.
4. The owner merges. The release filter and midnight cron publish one per day, as with any queued quote.
5. **Queue alert** (`queue-alert.yml`, 09:00 IST daily) opens a GitHub issue — emailed to the owner — when fewer than 5 days are queued, and closes it once a batch lands.

To change a quote in an open batch PR, edit `data/quotes.json` on that branch (keep the dates) and push; the workflow refreshes the PR description. Hand-added quotes (the daily workflow above) still work and simply take the next free date. New philosophers go in `data/philosophers.json`, modern people in `data/modern-voices.json` (and their source's host in the "Daily Wisdom" cloud environment's allowed domains, or the routine cannot open it); if their name sorts wrongly by last word, add them to `SORT_AS` in `js/app.js` too.

## Build phases
- **Phase 1 (MVP):** Repo + Pages deployment, today-view with date/time, quotes.json, daily add workflow, per-quote URLs, OG meta tags (at minimum site-wide card; per-quote cards if feasible).
- **Phase 2:** Archive page, random button, image support polish, share button (copy link).
- **Phase 3:** Supabase likes + analytics script.
- **Phase 4 (later):** Tags/filtering (done: themes and authors), "most loved" section driven by like counts, RSS feed. Per-author static pages (like `/t/`) are worth adding only for authors with 3+ quotes — one-quote pages read as thin content to search engines.

## Conventions
- Conventional, readable commit messages.
- All rights reserved (`LICENSE`, footer notice, `UNLICENSED` in package.json): the repo is public but not open source. Quotes belong to their authors. Keep `scripts/fonts/OFL.txt` with the Newsreader files, as its licence requires.
- No secrets in the repo. The Supabase anon key is safe to expose client-side (that's its purpose), but nothing else.
- Test the site locally (simple HTTP server) before pushing when making structural changes.
- Keep dependencies near zero. Prefer platform features over libraries.
