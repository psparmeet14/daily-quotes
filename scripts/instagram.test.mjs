import test from "node:test";
import assert from "node:assert/strict";
import { readQuotes } from "./lib/calendar.mjs";
import { ANY_MARKER, altTexts, caption, hasMarker, minutesToPostTime, shortAuthor, splitClosing } from "./lib/instagram.mjs";
import { plainProblems } from "./lib/voices.mjs";

const quotes = (await readQuotes()).sort((a, b) => (a.date < b.date ? -1 : 1));
const ready = quotes.map((q, i) => [q, i + 1]).filter(([q]) => q.simple);

test("every caption fits Instagram's limits and names its quote once", () => {
  assert.ok(ready.length > 0);
  for (const [q, n] of ready) {
    const c = caption(q, n);
    assert.ok(c.length <= 2200, q.id);
    assert.ok((c.match(/#/g) || []).length <= 30, q.id);
    assert.ok(hasMarker(c, n) && ANY_MARKER.test(c), q.id);
    assert.ok(altTexts(q).every((a) => a.length <= 1000), q.id);
  }
});

test("a quote number never matches a longer or shorter one", () => {
  assert.equal(hasMarker("Quote No. 173: Tagore", 17), false);
  assert.equal(hasMarker("Quote No. 17: Buddha", 173), false);
  assert.equal(hasMarker("A post made by hand about No. 173", 173), false);
  assert.equal(hasMarker(undefined, 173), false);
});

test("the closing thought is the end of the reflection, never all of it", () => {
  for (const q of quotes) {
    const [story, end] = splitClosing(q.description);
    assert.ok(story && end, q.id);
  }
  assert.equal(splitClosing("Long opening sentence that sets the scene. Nobody opts out. The choice is what kind.")[1], "Nobody opts out. The choice is what kind.");
});

test("the name on the slide keeps the caveat", () => {
  assert.equal(shortAuthor("Attributed to Helen Keller"), "Attributed to Helen Keller");
  assert.equal(shortAuthor("Unknown (commonly misattributed to Confucius)"), "Unknown");
});

test("plain-words text is short, simple and makes no unsourced claims", () => {
  for (const [q] of ready) assert.deepEqual(plainProblems(q), [], q.id);
  assert.equal(plainProblems({}).length, 2);
  assert.match(plainProblems({ simple: "Studies show 80% of people agree.", example: "You try it." }).join(), /needs a source/);
  assert.match(plainProblems({ simple: "x".repeat(300), example: "You try it." }).join(), /limit/);
});

test("automatic posts wait for 08:00 IST", () => {
  const at = (utc) => minutesToPostTime(new Date(`2026-12-31T${utc}:00Z`));
  assert.equal(at("02:30"), 0);   // 08:00 IST
  assert.equal(at("12:09"), 0);   // 17:39 IST, a late run still posts
  assert.equal(at("01:45"), 45);  // 07:15 IST
  assert.equal(at("18:30"), 480); // midnight IST
  assert.equal(at("23:51"), 159); // 05:21 IST
});
