/*
 * search.test.mjs — checks for js/search.js, run with `npm run test:search`.
 *
 * Uses a small fixed set of quotes rather than data/quotes.json, so adding a
 * quote can never break it. The one exception is the vocabulary check, which
 * reads the live file to confirm search only ever points at real themes.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Search = require("../js/search.js");

const quotes = [
  { quote: "The obstacle is the way.", author: "Marcus Aurelius, Meditations", person: "Marcus Aurelius", description: "What blocks you is the work.", tags: ["stoicism", "persistence"] },
  { quote: "It is not that we have a short time to live, but that we waste a lot of it.", author: "Seneca, On the Shortness of Life", person: "Seneca", description: "He wrote this to a man in charge of Rome’s grain supply.", tags: ["time", "purpose"] },
  { quote: "Life can only be understood backwards; but it must be lived forwards.", author: "Søren Kierkegaard, Journals", person: "Søren Kierkegaard", description: "A diary entry from 1843, on time.", tags: ["knowledge", "time"] },
  { quote: "Don’t explain your philosophy. Embody it.", author: "Attributed to Epictetus", person: "Epictetus", description: "Heartfelt, and a part of every school.", tags: ["character", "action"] },
  { quote: "True happiness is to enjoy the present.", author: "Seneca, On the Happy Life", person: "Seneca", description: "Without anxious dependence upon the future.", tags: ["attention", "stoicism"] },
  { quote: "Courage is not the absence of fear, but the triumph over it.", author: "Nelson Mandela", person: "Nelson Mandela", description: "He learned this in prison.", tags: ["courage", "character"] },
  { quote: "We are what we repeatedly do. Excellence, then, is not an act but a habit.", author: "Will Durant", person: "Will Durant", description: "Often given to Aristotle.", tags: ["discipline", "action"] },
  { quote: "The art of being wise is the art of knowing what to overlook.", author: "William James", person: "William James", description: null, tags: ["knowledge", "attention"] }
];
const index = Search.create(quotes);
const run = (q) => index.search(q);
const found = (q) => run(q).hits.map((h) => h.i);
const marked = (text, q, lead) => Search.segments(text, run(q).terms, lead).filter((s) => s.hit).map((s) => s.text);

test("finds quotes by text, author, theme and reflection", () => {
  assert.deepEqual(found("obstacle"), [0]);
  assert.deepEqual(found("mandela"), [5]);
  assert.ok(found("discipline").includes(6));
  assert.deepEqual(found("grain"), [1]);
});

test("a quote-text match ranks above author, theme and reflection matches", () => {
  assert.equal(found("time")[0], 1); // in the quote; #2 has it as theme and reflection
});

test("equal matches come back newest first", () => {
  assert.deepEqual(found("knowledge"), [7, 2]);
});

test("ignores case, accents and apostrophe style", () => {
  for (const q of ["SOREN", "søren", "Søren"]) assert.deepEqual(found(q), [2]);
  for (const q of ["don't", "don’t", "dont"]) assert.deepEqual(found(q), [3]);
});

test("matches word starts, never the middle of a word", () => {
  assert.deepEqual(found("art"), [7]); // not "Heartfelt" or "part"
  assert.ok(found("philos").includes(3));
});

test("joins simple word forms", () => {
  assert.ok(found("happy").includes(4));  // happiness
  assert.ok(found("habits").includes(6)); // habit
});

test("every word must match, in any order and across fields", () => {
  assert.deepEqual(found("way obstacle"), [0]);
  assert.deepEqual(found("seneca waste"), [1]);
});

test("does not lose results while the last word is being typed", () => {
  const target = "the obstacle is the way";
  for (let n = 5; n <= target.length; n++) {
    assert.ok(found(target.slice(0, n)).includes(0), `lost it at "${target.slice(0, n)}"`);
  }
});

test("the exact phrase comes first even when it is all common words", () => {
  assert.equal(found("it is not that we have")[0], 1);
});

test("widens everyday words to themes, and says so", () => {
  const r = run("stressed");
  assert.deepEqual(r.themes, ["stoicism", "attention"]);
  assert.equal(r.hits[0].i, 4); // carries both themes
  assert.equal(r.corrected, null);
});

test("a direct match outranks a theme match", () => {
  const r = run("fear");
  assert.equal(r.hits[0].i, 5);
});

test("corrects typos, and says so", () => {
  assert.equal(run("senaca").corrected, "seneca");
  assert.deepEqual(found("kiekegaard"), [2]);
  assert.equal(run("marcus aurelus").corrected, "marcus aurelius");
  assert.equal(run("obstalce").corrected, "obstacle"); // swapped letters
});

test("falls back to the closest quotes for a half-remembered line", () => {
  const r = run("it's not that we have little time but we waste it");
  assert.equal(r.partial, true);
  assert.equal(r.hits[0].i, 1);
});

test("finds nothing, rather than guessing, for nonsense", () => {
  const r = run("xyzzy qwrtp");
  assert.deepEqual(r.hits, []);
  assert.equal(r.corrected, null);
  assert.equal(r.partial, false);
});

test("blank, one-letter and punctuation-only queries are not searches", () => {
  for (const q of ["", "  ", "a", "“", "...", null, undefined]) {
    assert.equal(Search.usable(q), false);
    assert.deepEqual(run(q || "").hits, []);
  }
  assert.equal(Search.usable("समय"), true); // not Latin, still a search
});

test("text that looks like a pattern or markup is treated as text", () => {
  for (const q of ["(.*)+$", "[a-z", "<img src=x>", "constructor", "__proto__", "\\"]) {
    assert.doesNotThrow(() => run(q));
  }
});

test("highlights the original text and loses none of it", () => {
  const text = quotes[3].quote;
  assert.deepEqual(marked(text, "dont embody"), ["Don’t", "Embody"]);
  assert.equal(Search.segments(text, run("dont embody").terms).map((s) => s.text).join(""), text);
});

test("starts a long quote near the match when it would be cut off", () => {
  const long = "word ".repeat(40) + "obstacle at the end";
  const segs = Search.segments(long, run("obstacle").terms, 90);
  assert.equal(segs[0].text, "…");
  assert.ok(segs[1].text.length < 60);
  assert.ok(segs.some((s) => s.hit && s.text === "obstacle"));
});

test("explains a match the quote and byline do not show", () => {
  const why = (q, i) => Search.reason(quotes[i], run(q));
  assert.equal(why("obstacle", 0), null);
  assert.equal(why("seneca waste", 1), null);
  assert.deepEqual(why("discipline", 6), { themes: ["discipline"] });
  assert.deepEqual(why("stress", 4).themes, ["attention", "stoicism"]);
  assert.ok(why("grain", 1).desc);
});

test("only points at themes the site has", () => {
  const live = new Set(require("../data/quotes.json").flatMap((q) => q.tags));
  for (const c of Search.concepts) for (const t of c.themes) assert.ok(live.has(t), `${c.stem} -> ${t}`);
});
