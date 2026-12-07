// Retired page-view endpoint.
//
// Visitor analytics now come from Vercel Web Analytics
// (/_vercel/insights/script.js on every public page). The old tracker
// wrote one Postgres row per page view, which kept the Neon database
// awake — and billed — around the clock.
//
// Kept as a no-op (no DB access) so browsers still running a cached copy
// of the old script.js get a clean 204 instead of a 404.

export default function handler(req, res) {
  return res.status(204).end();
}
