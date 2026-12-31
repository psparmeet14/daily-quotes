/*
 * post-instagram.mjs — publish today's quote to Instagram as a carousel.
 *
 * Uses Meta's official Instagram API. The access token comes only from the
 * INSTAGRAM_TOKEN environment variable (a GitHub Actions secret), is sent as
 * a header, and is never printed.
 *
 *   --check  everything except publishing: finds the account, confirms the
 *            slides are online and has Instagram accept them. An unpublished
 *            draft expires by itself after 24 hours and is never visible.
 *   --post   the same, then publishes. Used by the "Run workflow" button.
 *   --auto   as --post, for the schedule. Never before 08:00 IST: a run up
 *            to an hour early waits, an earlier one stops. Does nothing until
 *            a first post has been made by hand with --post.
 *
 * Safe to run twice: the caption carries the quote's number, and a quote
 * whose number is already in a recent caption is not posted again.
 */
import { readQuotes, todayIST } from "./lib/calendar.mjs";
import { ANY_MARKER, HANDLE, SLIDES, altTexts, caption, hasMarker, minutesToPostTime, slideUrl } from "./lib/instagram.mjs";

const API = "https://graph.facebook.com/v27.0";
const mode = process.argv[2];
if (!["--check", "--post", "--auto"].includes(mode)) {
  console.error("usage: node scripts/post-instagram.mjs --check | --post | --auto");
  process.exit(2);
}
const inActions = process.env.GITHUB_ACTIONS === "true";
const say = (level, msg) => console.log(inActions ? `::${level} title=Instagram::${msg.replace(/%/g, "%25").replace(/\n/g, "%0A")}` : `${level}: ${msg}`);
const stop = (msg) => { say("error", msg); process.exit(1); };
const done = (msg) => { say("notice", msg); process.exit(0); };
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

const token = process.env.INSTAGRAM_TOKEN;
if (!token) stop("INSTAGRAM_TOKEN is empty. Add it under Settings → Secrets and variables → Actions.");

async function api(method, path, params = {}) {
  const url = new URL(`${API}/${path}`);
  const init = { method, headers: { Authorization: `Bearer ${token.trim()}` }, signal: AbortSignal.timeout(60000) };
  if (method === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    const e = body.error || {};
    throw new Error(`${method} ${path.replace(/^\d+/, "<account>")}: ${e.error_user_msg || e.message || res.status} (code ${e.code ?? res.status}${e.error_subcode ? "/" + e.error_subcode : ""})`);
  }
  return body;
}

// Instagram fetches and processes each image; Meta asks for at most one
// status check a minute, for up to five minutes.
async function ready(id, what) {
  await wait(3);
  for (let i = 0; i < 6; i++) {
    const { status_code: s, status } = await api("GET", id, { fields: "status_code,status" });
    if (s === "FINISHED") return;
    if (s === "ERROR" || s === "EXPIRED") throw new Error(`Instagram rejected ${what}: ${status || s}`);
    if (i < 5) await wait(60);
  }
  throw new Error(`Instagram was still processing ${what} after five minutes`);
}

async function online(url) {
  const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(30000) }).catch(() => null);
  return Boolean(res && res.ok && (res.headers.get("content-type") || "").startsWith("image/jpeg"));
}

async function main() {
  if (mode === "--auto") {
    const early = minutesToPostTime();
    if (early > 60) done(`Too early to post (${early} minutes before 08:00 IST). A later run will do it.`);
    if (early) await wait(early * 60);
  }
  const today = todayIST();
  const quotes = (await readQuotes()).sort((a, b) => (a.date < b.date ? -1 : 1));
  const n = quotes.findIndex((q) => q.date === today) + 1;
  if (!n) stop(`No quote is dated ${today}, so there is nothing to post.`);
  const q = quotes[n - 1];
  if (!q.simple || !q.example) stop(`${today} has no "simple" and "example" text, which slide 2 needs.`);

  const accounts = (await api("GET", "me/assigned_instagram_accounts", { fields: "id,username" })).data || [];
  const account = accounts.find((a) => a.username === HANDLE);
  if (!account) stop(`The token does not give access to @${HANDLE}.`);

  const recent = (await api("GET", `${account.id}/media`, { fields: "caption,permalink", limit: "50" })).data || [];
  const already = recent.find((m) => hasMarker(m.caption, n));
  if (already && mode !== "--check") done(`Quote No. ${n} is already posted: ${already.permalink}`);
  if (mode === "--auto" && !recent.some((m) => ANY_MARKER.test(m.caption || ""))) {
    done("Automatic posting starts after the first post is made with the Run workflow button.");
  }

  // Right after a push the site may still be deploying, so give it a while.
  const urls = Array.from({ length: SLIDES }, (_, k) => slideUrl(q.id, k + 1));
  const until = Date.now() + 15 * 60000;
  while (!(await Promise.all(urls.map(online))).every(Boolean)) {
    if (Date.now() > until) stop(`The slides for ${today} are not online at ${urls[0]}. Check the last website deploy.`);
    await wait(20);
  }

  const alts = altTexts(q);
  const children = [];
  for (let k = 0; k < SLIDES; k++) {
    children.push((await api("POST", `${account.id}/media`, { image_url: urls[k], is_carousel_item: "true", alt_text: alts[k] })).id);
  }
  for (let k = 0; k < SLIDES; k++) await ready(children[k], `slide ${k + 1}`);
  const post = (await api("POST", `${account.id}/media`, { media_type: "CAROUSEL", children: children.join(","), caption: caption(q, n) })).id;
  await ready(post, "the carousel");

  if (mode === "--check") done(`Ready: Instagram accepted all ${SLIDES} slides for Quote No. ${n} (${q.person}) on @${HANDLE}. Nothing was published.`);
  const { id } = await api("POST", `${account.id}/media_publish`, { creation_id: post });
  const { permalink } = await api("GET", id, { fields: "permalink" }).catch(() => ({}));
  done(`Posted Quote No. ${n} (${q.person}): ${permalink || id}`);
}

main().catch((e) => stop(e.message));
