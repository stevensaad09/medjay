// Rate Your CV usage limits — the single source of truth for the two
// guards in functions/api/rate-cv.js and the public counters served by
// functions/api/rate-cv-status.js. Not a route: exports no handlers.
//
// The windows (keep the counters and the guards in step):
//   - Per email: up to PER_EMAIL_LIMIT ratings per ROLLING 24 hours
//     (created_at >= now - 24h). Not a calendar day.
//   - Site: RATE_CV_SITE_CAP (default 100) per Dubai calendar day
//     (created_at >= the latest 00:00 Asia/Dubai, i.e. 20:00 UTC the
//     previous UTC day), so it resets at midnight Dubai time.
// Both are COUNT queries on cv_ratings (migrations/0006_cv_ratings.sql).
// Only counts ever leave this module — never scores, dates or emails.

// Soft launch (Steven's decision, 7 Dec 2026): 1 free rating per email
// every 24 hours, so the first 100 site ratings go to 100 different
// people instead of a few repeat submitters.
export const PER_EMAIL_LIMIT = 1;
export const DEFAULT_SITE_DAILY_CAP = 100;

// The site-wide daily cap comes from env RATE_CV_SITE_CAP so it can
// be raised (or lowered) from the Cloudflare dashboard without a
// deploy. Anything that is not a positive whole number — unset
// included — falls back to the default.
export function siteDailyCap(env) {
  const n = Number.parseInt(env && env.RATE_CV_SITE_CAP, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_SITE_DAILY_CAP;
}

export function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Ratings this (already normalised) email has had in the rolling
// 24 hours before `now`.
export async function countEmailRecent(env, email, now = Date.now()) {
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM cv_ratings WHERE email = ? AND created_at >= ?'
  ).bind(email, dayAgo).first();
  return row ? Number(row.n) || 0 : 0;
}

// Dubai is UTC+4 all year (no daylight saving), so a fixed offset is
// exact — no timezone library needed.
const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// ISO timestamp (UTC) of the start of the Dubai calendar day containing
// `now`: 00:00 Dubai = 20:00 UTC on the previous UTC day.
export function dubaiDayStart(now = Date.now()) {
  const dubaiMidnight = Math.floor((now + DUBAI_OFFSET_MS) / DAY_MS) * DAY_MS;
  return new Date(dubaiMidnight - DUBAI_OFFSET_MS).toISOString();
}

// Ratings across the whole site since the start of today's Dubai day.
export async function countSiteToday(env, now = Date.now()) {
  const dayStart = dubaiDayStart(now);
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM cv_ratings WHERE created_at >= ?'
  ).bind(dayStart).first();
  return row ? Number(row.n) || 0 : 0;
}

// All the counter numbers at once. `email` is optional: it is trimmed
// and lower-cased exactly as the rating endpoint does, and when it is
// missing or not a valid address the email fields are null (and no
// email query runs). Throws if D1 fails — callers decide the response.
export async function getRateCvCounts(env, email, now = Date.now()) {
  const siteCap = siteDailyCap(env);
  const clean = String(email || '').trim().toLowerCase();
  let emailUsed = null;
  let emailRemaining = null;
  if (clean && isValidEmail(clean)) {
    emailUsed = await countEmailRecent(env, clean, now);
    emailRemaining = Math.max(0, PER_EMAIL_LIMIT - emailUsed);
  }
  const siteUsed = await countSiteToday(env, now);
  return {
    siteCap,
    siteUsed,
    siteRemaining: Math.max(0, siteCap - siteUsed),
    emailUsed,
    emailRemaining,
  };
}
