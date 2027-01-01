/*
 * build-sitemap.mjs — list every public page for search engines.
 *
 * Writes sitemap.xml (gitignored, built in CI) with the home page, the
 * archive, each theme page and each released quote page. robots.txt points to
 * it. Run after filter-released.mjs, so a queued quote is never listed.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, lastDate, readQuotes } from "./lib/calendar.mjs";
import { SITE_URL } from "./lib/page-shell.mjs";

const quotes = (await readQuotes()).sort((a, b) => (a.date < b.date ? 1 : -1));
const newest = lastDate(quotes);
const themes = new Map();
for (const q of quotes) for (const t of q.tags || []) if (!themes.has(t)) themes.set(t, q.date);

const pages = [
  ["/", newest], ["/archive.html", newest],
  ...[...themes].sort().map(([t, date]) => [`/t/${t}.html`, date]),
  ...quotes.map((q) => [`/q/${q.id}.html`, q.date]),
];
await writeFile(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, date]) => `  <url><loc>${SITE_URL}${p}</loc><lastmod>${date}</lastmod></url>`).join("\n")}
</urlset>
`, "utf8");
console.log(`build-sitemap: listed ${pages.length} page(s)`);
