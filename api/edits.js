// Public patch list for a given page path. Runtime patcher on every
// public page hits this and applies changes on top of the static HTML.
// Cached at the edge briefly so we're not hammering Postgres per view.

import { sql } from "../lib/db.js";

export default async function handler(req, res) {
  try {
    if (!sql) return res.status(200).json({ patches: [] });
    const path = req.query && req.query.path;
    if (!path) return res.status(400).json({ error: "path required" });

    // No ensureSchema() here: public endpoints must stay to a single query
    // so a cold start doesn't run ~50 migration statements against Neon.
    // Admin endpoints still run it.

    // Order by created_at ASC so insert-after / insert-before patches
    // apply in the same order they were authored — later patches were
    // captured against the DOM state that earlier inserts already
    // produced, so their nth-of-type anchors need earlier inserts to
    // have already shifted the DOM.
    const rows = await sql`
      SELECT element_path, element_type, new_content, original
      FROM content_patches
      WHERE page_path = ${path} AND published = TRUE
      ORDER BY created_at ASC, id ASC
    `;

    // Edge cache to keep Neon asleep: Neon bills for every minute the
    // compute is awake, and any query keeps it up for ~5 minutes. With a
    // 10-minute edge cache + long SWR, Vercel serves visitors from cache
    // and refreshes in the background at most once per 10 min per page.
    // A fresh Publish reaches visitors within ~10 min. The admin's
    // "View live" link adds ?fresh=1, which makes the page append a
    // unique query param here and skip the edge cache entirely.
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600, stale-while-revalidate=86400");
    return res.status(200).json({ patches: rows });
  } catch (err) {
    console.warn("edits list error:", err && err.message);
    // Never break a page — return empty on error.
    return res.status(200).json({ patches: [] });
  }
}
