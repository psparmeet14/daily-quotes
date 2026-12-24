/*
 * voices.mjs — who the weekly batch draws from, and what a quote must read like.
 *
 * Two lists: data/philosophers.json (classic) and data/modern-voices.json
 * (modern). A week takes MODERN_PER_WEEK from the second and the rest from
 * the first. To change the mix, change that one number.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./calendar.mjs";

export const MODERN_PER_WEEK = 3;

// The share card and a phone screen both favour short quotes. From Oct to Dec
// 2026 the batch averaged 35 words, twice what the hand-picked quotes had, and
// readers of a daily quote do not study it. MAX is enforced; AIM is advice.
export const AIM_WORDS = 25;
export const MAX_WORDS = 35;
export const MAX_CHARS = 220;

const load = async (file, key) => JSON.parse(await readFile(path.join(ROOT, "data", file), "utf8"))[key];
export const readClassic = () => load("philosophers.json", "philosophers");
export const readModern = () => load("modern-voices.json", "voices");

// How many of a batch of `n` are modern: MODERN_PER_WEEK in a full week, and
// the same share of a short one.
export const modernCount = (n) => Math.round((n * MODERN_PER_WEEK) / 7);

// Words that mark an old translation. Not exhaustive: it catches the common
// ones, and the weekly-batch procedure asks for judgement on the rest.
const OLD = new Set(("thou thee thy thine thyself ye hath hast doth dost didst shalt wilt canst unto whence whither " +
  "wherefore verily nay tis twas thereof therein whereof wherein oft ere behoveth").split(" "));
const NOT_OLD = /^(teeth|seth|beth|elizabeth|kenneth|macbeth|nazareth|\w+ieth)$/; // "twentieth"
const MODERN_D = /^(i|he|she|we|you|they|who|it|that|there|how|what)'d$/;

export function oldWords(quote) {
  const words = String(quote).toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}']+/gu) || [];
  return [...new Set(words.map((w) => w.replace(/^'+|'+$/g, "")).filter((w) =>
    OLD.has(w) || (/^\w{2,}eth$/.test(w) && !NOT_OLD.test(w)) || (/\w'd$/.test(w) && !MODERN_D.test(w))))];
}

export const wordCount = (s) => String(s).split(/\s+/).filter(Boolean).length;

// What makes a quote too hard to read at a glance, as plain sentences.
export function readingProblems(quote) {
  const out = [];
  const n = wordCount(quote);
  if (n > MAX_WORDS) out.push(`${n} words (limit ${MAX_WORDS}, aim for ${AIM_WORDS})`);
  if (quote.length > MAX_CHARS) out.push(`${quote.length} characters (limit ${MAX_CHARS})`);
  const old = oldWords(quote);
  if (old.length) out.push(`old-fashioned wording: ${old.join(", ")}`);
  return out;
}
