// Dynamic page renderer.
// Serves user-authored pages created via the admin website editor.
// Vercel's fallback rewrite in vercel.json sends any URL that has no
// static file to /api/page?slug=... — so /wellness-programs becomes
// /api/page?slug=wellness-programs.
//
// Returns 404 (as an HTML page) when the slug isn't in the pages table.

import { sql } from "../lib/db.js";
import { renderPageHtml, render404Html } from "../lib/render-page.js";

// Edge-cache public responses so bots probing random URLs (which all
// land here via the catch-all rewrite) don't wake Neon on every hit.
// Editor (?edit=1) and "View live" (?fresh=1) requests are never cached.
const CACHE_OK = "public, max-age=0, s-maxage=300, stale-while-revalidate=86400";
// Short-ish 404 cache so a newly created page becomes reachable within ~10 min.
const CACHE_404 = "public, max-age=0, s-maxage=600, stale-while-revalidate=60";
const NO_STORE = "no-store, must-revalidate";

export default async function handler(req, res) {
  const raw = String((req.query && req.query.slug) || "").trim();
  const slug = raw.replace(/^\/+|\/+$/g, "").toLowerCase();
  const q = req.query || {};
  const uncached = q.edit !== undefined || q.fresh !== undefined;

  res.setHeader("Content-Type", "text/html; charset=utf-8");

  if (!slug || !sql) {
    res.setHeader("Cache-Control", uncached ? NO_STORE : CACHE_404);
    return res.status(404).send(render404Html());
  }

  try {
    const rows = await sql`
      SELECT slug, title, sections, meta_description
      FROM pages
      WHERE slug = ${slug} AND published = TRUE
      LIMIT 1
    `;
    if (!rows.length) {
      res.setHeader("Cache-Control", uncached ? NO_STORE : CACHE_404);
      return res.status(404).send(render404Html());
    }
    res.setHeader("Cache-Control", uncached ? NO_STORE : CACHE_OK);
    return res.status(200).send(renderPageHtml(rows[0]));
  } catch (err) {
    console.error("page render error:", err);
    res.setHeader("Cache-Control", NO_STORE);
    return res.status(500).send(render404Html("Something went wrong loading this page."));
  }
}
