/*
 * schedule-batch.mjs — put a prepared batch of quotes on the calendar.
 *
 * Takes drafted entries (no id or date) and assigns them to the days right
 * after the last queued quote, in a random order that keeps the archive
 * varied: modern and classic voices take turns (never two modern days in a
 * row, nor three classic), no two consecutive days share a theme, and nobody
 * returns within 21 days. Quotes too long or old-fashioned to read at a
 * glance are refused (see lib/voices.mjs). The entries are appended to
 * data/quotes.json in the file's own layout — one field per line, tags on one
 * line — so the diff is a pure addition, and the release filter then
 * publishes one per day.
 *
 * Usage: node scripts/schedule-batch.mjs <batch.json>
 *   batch.json: [{ quote, author, person, source, description, simple, example, tags }, ...]
 * Run check-duplicates.mjs afterwards; this only does the calendar.
 */
import { readFile, writeFile } from "node:fs/promises";
import { randomInt } from "node:crypto";
import { AUTHOR_GAP_DAYS, QUOTES_FILE, addDays, cycleEnd, daysBetween, lastDate, lastUsedBy } from "./lib/calendar.mjs";
import { plainProblems, readModern, readingProblems } from "./lib/voices.mjs";

const batchFile = process.argv[2];
if (!batchFile) {
  console.error("usage: node scripts/schedule-batch.mjs <batch.json>");
  process.exit(2);
}

const src = await readFile(QUOTES_FILE, "utf8");
const quotes = JSON.parse(src);
const batch = JSON.parse(await readFile(batchFile, "utf8"));

const problems = [];
batch.forEach((e, i) => {
  const at = `entry ${i + 1}`;
  for (const k of ["quote", "author", "description", "source"]) {
    if (typeof e[k] !== "string" || !e[k].trim()) problems.push(`${at}: missing ${k}`);
  }
  if (!("person" in e) || (e.person !== null && typeof e.person !== "string")) problems.push(`${at}: person must be a name or null`);
  if (!Array.isArray(e.tags) || e.tags.length !== 2) problems.push(`${at}: needs exactly two tags`);
  if (typeof e.source === "string" && !/^https?:\/\//.test(e.source)) problems.push(`${at}: source must be a URL`);
  if (typeof e.quote === "string") for (const p of readingProblems(e.quote)) problems.push(`${at} (${e.person}): ${p}`);
  for (const p of plainProblems(e)) problems.push(`${at} (${e.person}): ${p}`);
  if ("id" in e || "date" in e) problems.push(`${at}: leave id/date out — this script assigns them`);
});
const people = batch.map((e) => e.person).filter(Boolean);
if (new Set(people).size !== people.length) problems.push("the same person appears twice in one batch");
if (problems.length) {
  console.error("schedule-batch: " + problems.join("\n  "));
  process.exit(1);
}

const last = lastDate(quotes);
const start = addDays(last, 1);
const end = cycleEnd(quotes);
if (daysBetween(start, end) + 1 < batch.length) {
  console.error(`schedule-batch: only ${daysBetween(start, end) + 1} day(s) left in the cycle (ends ${end})`);
  process.exit(1);
}

const lastUsed = lastUsedBy(quotes);
const prevTags = (quotes.find((q) => q.date === last) || {}).tags || [];
const dates = batch.map((_, i) => addDays(start, i));

const modernNames = new Set((await readModern()).map((p) => p.person));
const isModern = (e) => modernNames.has(e.person);
// The two days before the batch, so the turn-taking carries across weeks.
const tail = quotes.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-2).map(isModern);

function takesTurns(order) {
  const run = [...tail, ...order.map(isModern)];
  for (let i = tail.length; i < run.length; i++) {
    if (run[i] && run[i - 1]) return false;
    if (!run[i] && i > 1 && !run[i - 1] && !run[i - 2]) return false;
  }
  return true;
}

function fits(order, turns, themes) {
  if (turns && !takesTurns(order)) return false;
  let before = prevTags;
  for (let i = 0; i < order.length; i++) {
    const e = order[i];
    if (e.person && lastUsed.has(e.person) && daysBetween(lastUsed.get(e.person), dates[i]) < AUTHOR_GAP_DAYS) return false;
    if (themes && e.tags.some((t) => before.includes(t))) return false;
    before = e.tags;
  }
  return true;
}

function shuffled(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

// Random restarts: 7 entries have 5,040 orders, so this finds a valid one
// almost at once. Themes are relaxed first, then turn-taking, and only if no
// order can satisfy them.
let order = null;
const dropped = [];
for (const [turns, themes] of [[true, true], [true, false], [false, true], [false, false]]) {
  for (let t = 0; t < 50000 && !order; t++) {
    const o = shuffled(batch);
    if (fits(o, turns, themes)) order = o;
  }
  if (order) {
    if (!themes) dropped.push("a shared theme on consecutive days");
    if (!turns) dropped.push("a run of modern or classic days");
    break;
  }
}
if (!order) {
  console.error(`schedule-batch: no order keeps every author ${AUTHOR_GAP_DAYS}+ days from their last quote — swap someone`);
  process.exit(1);
}

const S = JSON.stringify;
const block = order.map((e, i) => [
  "  {",
  `    "id": ${S(dates[i])},`,
  `    "date": ${S(dates[i])},`,
  `    "quote": ${S(e.quote)},`,
  `    "author": ${S(e.author)},`,
  `    "person": ${S(e.person)},`,
  `    "source": ${S(e.source)},`,
  `    "description": ${S(e.description)},`,
  `    "simple": ${S(e.simple)},`,
  `    "example": ${S(e.example)},`,
  `    "image": null,`,
  `    "tags": [${e.tags.map(S).join(", ")}]`,
  "  }",
].join("\n")).join(",\n");

if (!/\n  \}\n\]\s*$/.test(src)) {
  console.error("schedule-batch: data/quotes.json does not end the way this script expects");
  process.exit(1);
}
const out = src.replace(/\n  \}\n\]\s*$/, "\n  },\n" + block + "\n]\n");
JSON.parse(out);
await writeFile(QUOTES_FILE, out, "utf8");

console.log(`schedule-batch: queued ${order.length} quote(s), ${dates[0]} to ${dates.at(-1)}`);
if (dropped.length) console.log(`  note: no order avoided ${dropped.join(" or ")}; scheduled anyway`);
order.forEach((e, i) => console.log(`  ${dates[i]}  ${isModern(e) ? "modern " : "classic"}  ${(e.person || "Unknown origin").padEnd(28)} ${e.tags.join(", ")}`));
