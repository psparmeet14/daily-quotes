# Daily Wisdom

One quote a day on life, happiness, success, wealth, health, and wellbeing.

**Live:** https://www.dailywisdom365.com/

A calm, editorial, zero-dependency static site. Quotes live in
[`data/quotes.json`](data/quotes.json) — no database, no CMS. Every push to
`main` auto-deploys to GitHub Pages via GitHub Actions.

## Adding a quote (daily workflow)

Tell Claude Code, in one message:

> Add today's quote: "&lt;quote&gt;" — &lt;author&gt;. Description: &lt;text&gt;. Image: &lt;path or none&gt;.

Claude appends the entry to `data/quotes.json`, copies/compresses any image into
`images/`, commits as `Add quote for <date>`, and pushes. The deploy runs
automatically.

**Scheduling ahead:** send several quotes at once and they're queued as
future-dated entries in `quotes.json`. A daily cron redeploys at midnight IST,
and the build drops not-yet-released quotes, so each one goes live — archive,
share page, and all — only on its own day.

## Structure

```
index.html            Today's quote (default view)
archive.html          All quotes, newest first
css/style.css         Visual system (ported from Claude Design reference)
js/app.js             App logic — data-driven from quotes.json
js/search.js          Search matching, ranking and highlighting (no DOM)
data/quotes.json      The quotes (source of truth)
images/               Optional per-quote images (named by date)
scripts/build-og.mjs  Pre-renders per-quote Open Graph pages into /q/ (CI)
scripts/build-og-image.mjs  Renders a per-quote share card PNG into /q/img/ (CI)
scripts/build-tags.mjs  Builds a page + card per theme into /t/ (CI)
scripts/filter-released.mjs  Drops future-dated (queued) quotes at deploy time (CI)
scripts/coverage.mjs  Reports which calendar days still need a quote (local only)
scripts/check-duplicates.mjs  Flags a quote that has already been used (local only)
scripts/search.test.mjs  Tests for js/search.js — `npm run test:search` (local only)
scripts/fonts/        Newsreader subset used to render the share cards
og-default.png        Site-wide fallback share card
.github/workflows/    Pages deployment
```

## Sharing / Open Graph

Static per-quote pages are generated at build time under `/q/<date>.html`, each
carrying its own Open Graph / Twitter Card tags so shared links unfurl into a
rich preview. Each page points at a per-quote **share card** — a 1200×630 PNG
rendered from the quote text itself (into `/q/img/<date>.png`) in the site's
serif on the brand background, so every shared link previews with the actual
quote. The **Share** button copies that link. Human visitors are bounced to the
SPA; crawlers read the meta tags.

The card generator uses two build-time dev-dependencies (`satori` +
`@resvg/resvg-js`); the deployed site itself has **no runtime dependencies**.
CI runs `npm ci` then the build scripts — see `.github/workflows/deploy.yml`.

## Themes

Each quote carries exactly two themes from a controlled set of 14 (see
CLAUDE.md). They drive two things:

- **In-page filtering** — chips above the archive grid, and the themes under
  each quote link through to `?tag=<theme>`.
- **Static theme pages** at `/t/<theme>.html`, built in CI, each with its own
  Open Graph card and a crawlable list of that theme's quotes. The in-page
  filter is invisible to search engines; these pages are the indexable
  surface, and they bounce human visitors into the filtered archive.

## Search

The box above the archive (also behind the header icon, or the `/` key) searches
quote text, author, themes and reflections as you type, with a shareable
`?q=<text>` link. It runs in the browser over the quotes already loaded: no
index file, no service, no library. Results rank by where the words were found,
and it falls back, in order, to related themes, typo correction, then the
closest partial matches, saying so whenever it does.

`CONCEPTS` in `js/search.js` maps everyday words the quotes rarely use
("stress", "motivation") to the themes that answer them. Add to it when a
reasonable search comes back empty.

## Roadmap

- **Phase 1 (done):** Site, deploy, today view, per-quote URLs, OG cards, daily workflow.
- **Phase 2:** Archive, random, image polish, share — *shipped alongside Phase 1.*
- **Phase 3:** Supabase-backed global like counts + analytics. *(Likes are currently local-only.)*
- **Phase 4:** Tags/filtering, "most loved", RSS.
