/*
 * build-og.mjs — pre-render one static HTML page per quote under /q/<date>.html.
 *
 * Why: the site is a static SPA that reads quotes.json at runtime, but social
 * crawlers (LinkedIn, X, Slack, Facebook) do NOT run JS. So each shared link
 * needs its own server-rendered <meta> tags to unfurl into a rich card. Each
 * page is the real index.html with the quote's tags and text written in, and
 * js/app.js opens on the quote in the address. Nothing redirects, so search
 * engines can list the pages too (see lib/page-shell.mjs).
 *
 * Zero dependencies. Run: `node scripts/build-og.mjs` (also runs in CI).
 */
import { readFile, writeFile, mkdir, rm, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_URL, esc, put, readTemplate, shell } from "./lib/page-shell.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const truncate = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const longDate = (id) => new Date(id + "T00:00:00Z").toLocaleDateString("en-US",
  { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

// index.html with this quote written in. The share card (built by
// build-og-image.mjs into q/img/<id>.png) is text only, no photo, even when
// the quote has its own image, so every preview stays clean and on-brand.
function page(template, q, num) {
  let html = shell(template, {
    title: `“${q.quote}” — ${q.author} · Daily Wisdom`,
    desc: q.description
      ? truncate(q.description, 200)
      : `Quote №${num} · Daily Wisdom — one quote a day on life, wealth, health, and wellbeing.`,
    url: `${SITE_URL}/q/${q.id}.html`,
    image: `${SITE_URL}/q/img/${q.id}.png`,
    type: "article",
  });
  const fill = (id, tag, cls, text) => {
    const attrs = `id="${id}"${cls ? ` class="${cls}"` : ""}`;
    html = put(html, `<${tag} ${attrs}></${tag}>`, `<${tag} ${attrs}>${esc(text)}</${tag}>`);
  };
  fill("date-label", "span", "", longDate(q.id));
  fill("quote-num", "div", "quote-num", `Quote №${num}`);
  fill("quote-text", "blockquote", "quote-text", `“${q.quote}”`);
  fill("quote-author", "div", "quote-author", `— ${q.author}`);
  fill("quote-desc", "p", "quote-desc", q.description || "");
  return html;
}

async function main() {
  const raw = await readFile(path.join(ROOT, "data", "quotes.json"), "utf8");
  const quotes = JSON.parse(raw).slice().sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  );

  const template = await readTemplate("index.html");
  const outDir = path.join(ROOT, "q");
  await mkdir(outDir, { recursive: true });
  // Clear stale top-level pages but preserve q/img (the per-quote card PNGs,
  // which build-og-image.mjs manages) so build order between the two doesn't
  // matter.
  if (existsSync(outDir)) {
    for (const f of await readdir(outDir)) {
      if (f.endsWith(".html")) await rm(path.join(outDir, f), { force: true });
    }
  }

  for (let i = 0; i < quotes.length; i++) {
    const q = quotes[i];
    await writeFile(path.join(outDir, `${q.id}.html`), page(template, q, i + 1), "utf8");
  }

  console.log(`build-og: wrote ${quotes.length} page(s) to /q using SITE_URL=${SITE_URL}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
