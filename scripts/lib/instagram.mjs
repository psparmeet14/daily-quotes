/*
 * instagram.mjs — what an Instagram post of a quote says, in one place.
 *
 * Shared by build-instagram.mjs (draws the slides), post-instagram.mjs
 * (publishes them) and the tests. No dependencies, no network.
 */
export const HANDLE = "thedailywisdom365";
export const SITE = "https://www.dailywisdom365.com";
export const SLIDES = 4;

// Slides are only built for the last few released days: Instagram copies the
// images when it posts, so older ones are never needed again.
export const KEEP_DAYS = 3;

// Posts go out at 08:00 IST. Minutes left until then, 0 once it has passed.
export const POST_HOUR = 8;
export function minutesToPostTime(now = new Date()) {
  const [h, m] = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }).split(":").map(Number);
  return Math.max(0, POST_HOUR * 60 - (h * 60 + m));
}

export const slidePath = (id, k) => `ig/${id}-${k}.jpg`;
export const slideUrl = (id, k) => `${SITE}/${slidePath(id, k)}`;

export const curly = (s) => String(s)
  .replace(/(^|[\s(\[—–-])'/g, "$1‘").replace(/'/g, "’")
  .replace(/(^|[\s(\[—–-])"/g, "$1“").replace(/"/g, "”");

// "Seneca, Of a Happy Life (trans. …)" -> "Seneca". Keeps "Attributed to X".
export const shortAuthor = (a) =>
  String(a || "").replace(/\s*\([^)]*\)\s*$/, "").split(",")[0].trim() || String(a || "");

// The reflection and its closing thought. House style ends on a plain,
// practical point, so the last sentence gets its own line; a very short one
// takes the sentence before it along, unless that would make it a paragraph.
export function splitClosing(description) {
  const s = curly(description).split(/(?<=[.!?][’”]?)\s+(?=[A-Z‘“])/);
  let end = s.pop();
  while (s.length > 1 && end.length < 45 && s.at(-1).length + end.length < 130) end = `${s.pop()} ${end}`;
  return [s.join(" "), end];
}

// The marker that ties a post to a quote. The poster looks for it in recent
// captions, so a re-run can never publish the same quote twice.
export const marker = (n) => `Quote No. ${n}`;
export const hasMarker = (caption, n) => new RegExp(`\\bQuote No\\. ${n}\\b`).test(caption || "");
export const ANY_MARKER = /\bQuote No\. \d+\b/;

const hashtag = (s) => "#" + String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/g, "o")
  .toLowerCase().replace(/[^a-z0-9]/g, "");

export function caption(q, n) {
  const tags = ["#dailywisdom", "#quoteoftheday", ...(q.tags || []).map(hashtag), ...(q.person ? [hashtag(q.person)] : [])];
  return [
    splitClosing(q.description)[1],
    curly(q.simple),
    `${marker(n)}: ${curly(q.author)}`,
    // Also shared to the Facebook Page, where "link in bio" means nothing.
    "A new quote every day, with its story and its source, at dailywisdom365.com",
    [...new Set(tags)].join(" "),
  ].join("\n\n");
}

// Read aloud by screen readers; Instagram allows 1,000 characters each.
export const altTexts = (q) => [
  `Quote: “${curly(q.quote)}” ${shortAuthor(q.author)}`,
  `In simple words: ${curly(q.simple)} For example: ${curly(q.example)}`,
  `Behind the quote: ${curly(q.description)}`,
  `Where it comes from: ${curly(q.author)}. dailywisdom365.com`,
].map((s) => s.slice(0, 1000));
