/*
 * page-shell.mjs — turn index.html or archive.html into a page of its own.
 *
 * /q/<date>.html and /t/<theme>.html are the real site opened on one quote or
 * theme: the same HTML, with that page's own title, share tags and canonical
 * address, and its text already written in. People get the full app with no
 * redirect, share previews get their tags, and Google gets a page with
 * content it can list (it will not list a page that redirects).
 *
 * Every replacement must find its place in the template, or the build stops:
 * a silent miss would publish hundreds of pages with the wrong title.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./calendar.mjs";

export const SITE_URL = (process.env.SITE_URL || "https://www.dailywisdom365.com").replace(/\/+$/, "");

export const esc = (s) => String(s == null ? "" : s)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const readTemplate = (name) => readFile(path.join(ROOT, name), "utf8");

// Replace the one place `find` matches. A function keeps "$" in quotes literal.
export function put(html, find, text) {
  const hits = typeof find === "string" ? html.split(find).length - 1 : (html.match(new RegExp(find.source, "g")) || []).length;
  if (hits !== 1) throw new Error(`page-shell: expected one match for ${find}, found ${hits}`);
  return html.replace(find, () => text);
}

export function shell(template, { title, desc, url, image, type }) {
  const head = template.slice(0, template.indexOf("</head>"));
  const rest = template.slice(head.length);
  const bare = head
    .replace(/\s*<title>[\s\S]*?<\/title>/, "")
    .replace(/\s*<meta (?:name="description"|property="og:[^"]*"|name="twitter:[^"]*")[^>]*>/g, "")
    .replace(/\s*<link rel="canonical"[^>]*>/, "")
    .replace(/\s*<!-- Site-wide Open Graph[\s\S]*?-->/, "");
  // The base address comes before anything relative, so css/, js/ and data/
  // resolve from the site root although the page sits in a folder.
  return put(bare, '<meta charset="utf-8">', `<meta charset="utf-8">
  <base href="/">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${esc(url)}">
  <meta property="og:site_name" content="Daily Wisdom">
  <meta property="og:type" content="${esc(type)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(desc)}">
  <meta name="twitter:image" content="${esc(image)}">`) + rest;
}
