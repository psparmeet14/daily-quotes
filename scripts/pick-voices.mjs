/*
 * pick-voices.mjs — choose who the next weekly batch draws from.
 *
 * Three modern people from data/modern-voices.json and four philosophers from
 * data/philosophers.json (the mix is MODERN_PER_WEEK in lib/voices.mjs).
 * Within each list: least-quoted first, so the names fill up evenly over the
 * year, and random among equals — that is where the "random person each day"
 * comes from. Nobody quoted in the 21 days before the batch starts is
 * eligible. To keep a week varied it takes one modern person per field, at
 * most two philosophers from one tradition, and one philosopher whose works
 * are still in copyright (those are slower to verify). Alternates are listed
 * per group, in case a pick yields nothing worth posting.
 *
 * Usage: node scripts/pick-voices.mjs [count=7] [alternates per group=2]
 * Read-only; prints JSON for the weekly-batch procedure to work from.
 */
import { randomInt } from "node:crypto";
import { AUTHOR_GAP_DAYS, addDays, cycleEnd, daysBetween, lastDate, lastUsedBy, readQuotes } from "./lib/calendar.mjs";
import { modernCount, readClassic, readModern } from "./lib/voices.mjs";

const want = Number(process.argv[2] || 7);
const alternates = Number(process.argv[3] || 2);

const quotes = await readQuotes();
const start = addDays(lastDate(quotes), 1);
const end = cycleEnd(quotes);
const room = daysBetween(start, end) + 1;
if (room <= 0) {
  console.log(JSON.stringify({ batchStart: start, cycleEnd: end, modern: null, classic: null, note: "The 365-day cycle is full." }, null, 2));
  process.exit(0);
}
const count = Math.min(want, room);
const modern = modernCount(count);

const uses = new Map();
for (const q of quotes) if (q.person) uses.set(q.person, (uses.get(q.person) || 0) + 1);
const lastUsed = lastUsedBy(quotes);
const cutoff = addDays(start, -AUTHOR_GAP_DAYS);

// Shuffle, then a stable sort by use count: random order within each count.
function ranked(roster) {
  const pool = roster.filter((p) => !(lastUsed.get(p.person) > cutoff));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.sort((a, b) => (uses.get(a.person) || 0) - (uses.get(b.person) || 0));
}

// The first `n` of the pool that `limits` allows. Each limit is [group, max]:
// at most `max` people for whom group(p) gives the same non-null answer.
function choose(pool, n, limits) {
  const seen = limits.map(() => new Map());
  const out = [];
  for (const p of pool) {
    if (out.length >= n) break;
    const keys = limits.map(([group]) => group(p));
    if (keys.some((k, i) => k != null && (seen[i].get(k) || 0) >= limits[i][1])) continue;
    keys.forEach((k, i) => { if (k != null) seen[i].set(k, (seen[i].get(k) || 0) + 1); });
    out.push(p);
  }
  return out;
}

const view = (p) => ({
  person: p.person,
  quotedSoFar: uses.get(p.person) || 0,
  lastQuoted: lastUsed.get(p.person) || null,
  ...(p.field ? { field: p.field } : { tradition: p.tradition }),
  sources: p.sources,
  ...(p.copyrighted ? { copyrighted: true } : {}),
  ...(p.beware ? { beware: p.beware } : {}),
  ...(p.notes ? { notes: p.notes } : {}),
});
const group = (chosen, n) => ({ picks: chosen.slice(0, n).map(view), alternates: chosen.slice(n).map(view) });

const modernChosen = choose(ranked(await readModern()), modern + alternates, [[(p) => p.field, 1]]);
const classicChosen = choose(ranked(await readClassic()), count - modern + alternates, [
  [(p) => p.tradition.split(/[ (]/)[0], 2],
  [(p) => (p.copyrighted ? "copyrighted" : null), 1],
]);

console.log(JSON.stringify({
  batchStart: start,
  batchEnd: addDays(start, count - 1),
  cycleEnd: end,
  modern: group(modernChosen, modern),
  classic: group(classicChosen, count - modern),
}, null, 2));
