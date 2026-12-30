/*
 * build-instagram.mjs — draw the four Instagram carousel slides for a quote.
 *
 *   1 the quote · 2 in simple words, with an everyday example
 *   3 behind the quote (the site's reflection) · 4 where it comes from
 *
 * 1080x1350 (4:5, the tallest Instagram allows) JPEGs — the only image format
 * its API accepts — in ig/<date>-<1..4>.jpg (gitignored, built in CI). They
 * are served by the site because Instagram fetches each image from a public
 * URL when post-instagram.mjs publishes. Same fonts and colours as the site.
 *
 * Only the last few released days are drawn, and only quotes that have the
 * `simple` and `example` text slide 2 needs. Run after filter-released.mjs.
 *
 * Usage: node scripts/build-instagram.mjs [date ...]   (dates: draw just these)
 *        node scripts/build-instagram.mjs --check      (does every quote fit?)
 */
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import jpeg from "jpeg-js";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { ROOT, addDays, readQuotes, todayIST } from "./lib/calendar.mjs";
import { HANDLE, KEEP_DAYS, curly, shortAuthor, slidePath, splitClosing } from "./lib/instagram.mjs";

const font = (f) => readFile(path.join(ROOT, "scripts", "fonts", f));
const fonts = [
  { name: "Newsreader", data: await font("nr-400-normal.woff"), weight: 400, style: "normal" },
  { name: "Newsreader", data: await font("nr-500-normal.woff"), weight: 500, style: "normal" },
  { name: "Newsreader", data: await font("nr-600-normal.woff"), weight: 600, style: "normal" },
  { name: "Newsreader", data: await font("nr-400-italic.woff"), weight: 400, style: "italic" },
];

const W = 1080, H = 1350, PAD = 96, INNER = W - 2 * PAD;
const LIGHT = { bg: "#F7F4ED", ink: "#29261F", mute: "#6B6357", gold: "#A98B4F" };
const DARK = { bg: "#191713", ink: "#EAE4D6", mute: "#A39C8B", gold: "#C2A05F" };

const el = (style, children = "") => ({ type: "div", props: { style: { display: "flex", ...style }, children } });
const col = (style, children) => el({ flexDirection: "column", ...style }, children);
const rule = (c, style) => el({ width: 72, height: 4, backgroundColor: c.gold, ...style });
const arrow = (c) => ({ type: "svg", props: { width: 46, height: 20, viewBox: "0 0 46 20", style: { marginLeft: 16 },
  children: { type: "path", props: { d: "M1 10 H43 M35 2 L43 10 L35 18", stroke: c.gold, strokeWidth: 2.5, fill: "none" } } } });

const frame = (c, left, right, body, foot) => col(
  { width: W, height: H, justifyContent: "space-between", backgroundColor: c.bg, color: c.ink, padding: `${PAD}px ${PAD}px 92px`, fontFamily: "Newsreader" },
  [
    el({ justifyContent: "space-between", fontSize: 27, letterSpacing: 4, textTransform: "uppercase", color: c.gold, fontWeight: 600 },
      [el({}, left), el({ color: c.mute, fontWeight: 400 }, right)]),
    col({ flexGrow: 1, justifyContent: "center" }, body),
    ...(foot ? [foot] : []),
  ]);

// The largest size whose text fits the room, measured rather than guessed.
async function fit(make, sizes, room) {
  for (const size of sizes) {
    const svg = await satori(col({ width: INNER, fontFamily: "Newsreader" }, make(size)), { width: INNER, fonts });
    if (+svg.match(/height="([\d.]+)"/)[1] <= room) return make(size);
  }
  return null;
}
const range = (from, to, step) => Array.from({ length: Math.floor((from - to) / step) + 1 }, (_, i) => from - i * step);

async function slides(q, n) {
  const who = curly(shortAuthor(q.author));
  const [story, closing] = splitClosing(q.description);
  const len = q.quote.length;
  const bodies = await Promise.all([
    fit((s) => [el({ fontSize: s, lineHeight: 1.24, fontWeight: 500, letterSpacing: -0.8, textWrap: "balance" }, `“${curly(q.quote)}”`)],
      range(len <= 30 ? 132 : len <= 60 ? 112 : len <= 100 ? 96 : len <= 150 ? 84 : 76, 52, 4), 900),
    q.simple && fit((s) => [
      el({ fontSize: s, lineHeight: 1.3, fontWeight: 500, letterSpacing: -0.4, textWrap: "balance" }, curly(q.simple)),
      rule(LIGHT, { marginTop: 52 }),
      el({ marginTop: 36, fontSize: 38, fontStyle: "italic", color: LIGHT.mute }, "For example"),
      el({ marginTop: 14, fontSize: s - 16, lineHeight: 1.36, textWrap: "balance" }, curly(q.example)),
    ], range(68, 52, 2), 1040),
    fit((s) => [
      el({ fontSize: s, lineHeight: 1.46 }, story),
      rule(LIGHT, { marginTop: 44 }),
      el({ marginTop: 36, fontSize: s + 8, lineHeight: 1.32, fontWeight: 600, textWrap: "balance" }, closing),
    ], range(52, 38, 2), 1040),
    fit((s) => [
      el({ fontSize: s, lineHeight: 1.3, fontWeight: 500, textWrap: "balance" }, curly(q.author)),
      ...(q.source ? [el({ marginTop: 40, fontSize: 36, fontStyle: "italic", color: DARK.mute }, "Checked word for word against the source.")] : []),
    ], range(58, 40, 2), 820),
  ]);
  const [quote, simple, behind, source] = bodies;
  return [
    quote && frame(LIGHT, "Daily Wisdom", `No. ${n}`, quote, col({}, [rule(LIGHT, { marginBottom: 30 }),
      el({ justifyContent: "space-between", alignItems: "center" }, [
        el({ fontSize: 32, lineHeight: 1.25, letterSpacing: 2, textTransform: "uppercase", color: LIGHT.mute, fontWeight: 500, maxWidth: 560 }, who),
        el({ alignItems: "center", fontSize: 36, fontStyle: "italic", color: LIGHT.mute }, [el({}, "what it means"), arrow(LIGHT)])])])),
    simple && frame(LIGHT, "In simple words", "", simple),
    behind && frame(LIGHT, "Behind the quote", who.length > 22 ? "" : who, behind),
    source && frame(DARK, "Where it comes from", "", source, col({}, [rule(DARK, { marginBottom: 34 }),
      el({ fontSize: 56, fontWeight: 600 }, "dailywisdom365.com"),
      el({ marginTop: 12, fontSize: 36, color: DARK.mute }, `One quote a day. Follow @${HANDLE}`)])),
  ];
}

const quotes = (await readQuotes()).sort((a, b) => (a.date < b.date ? -1 : 1));
const args = process.argv.slice(2);

if (args[0] === "--check") {
  const names = ["quote", "simple words", "behind the quote", "source"];
  const bad = (await Promise.all(quotes.map(async (q, i) => (await slides(q, i + 1))
    .map((s, k) => (s || (k === 1 && !q.simple) ? null : `${q.id}: the ${names[k]} slide does not fit`))))).flat().filter(Boolean);
  bad.forEach((b) => console.log("  " + b));
  console.log(`build-instagram: ${quotes.length} quotes checked, ${bad.length} slide(s) too full`);
  process.exit(bad.length ? 1 : 0);
}

const today = todayIST();
const wanted = args.length ? quotes.filter((q) => args.includes(q.id))
  : quotes.filter((q) => q.date <= today && q.date > addDays(today, -KEEP_DAYS));
await mkdir(path.join(ROOT, "ig"), { recursive: true });
let drawn = 0;
for (const q of wanted) {
  if (!q.simple || !q.example) { console.log(`  ${q.id}: skipped, no simple/example text`); continue; }
  const pages = await slides(q, quotes.indexOf(q) + 1);
  if (pages.some((p) => !p)) { console.log(`  ${q.id}: skipped, a slide does not fit`); continue; }
  for (let k = 0; k < pages.length; k++) {
    const img = new Resvg(await satori(pages[k], { width: W, height: H, fonts })).render();
    await writeFile(path.join(ROOT, slidePath(q.id, k + 1)), jpeg.encode({ data: img.pixels, width: img.width, height: img.height }, 92).data);
  }
  drawn++;
}
console.log(`build-instagram: drew ${drawn} carousel(s) in ig/`);
