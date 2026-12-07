// Cloudflare Pages Function
// Handles GET /api/rate-cv-status[?email=you@example.com]
//
// The usage counters on /job-seekers/rate-your-cv/. Returns COUNTS
// ONLY — never scores, dates or anything else from cv_ratings:
//   { ok: true, siteCap, siteUsed, siteRemaining, emailUsed, emailRemaining }
// siteUsed counts the current Dubai day (resets at midnight Dubai); emailUsed
// counts the rolling last 24 hours. Both come from
// functions/_lib/rate-cv-limits.js, the same helper the guards in
// functions/api/rate-cv.js use, so the page and the enforcement agree.
// A missing or invalid email is not an error: the email fields are null.
//
// No login (Steven's decision, 7 Dec 2026): a per-email count reveals
// nothing useful about anyone; an OTP gate may come later.
//
// Informational only: the counters never let anyone past the guards —
// every submission is still checked by /api/rate-cv itself.
//
// Handled failures answer 500, never 502: Cloudflare replaces a
// function's 502 with its own plain error page on this project.

import { getRateCvCounts } from '../_lib/rate-cv-limits.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  try {
    if (!env || !env.DB) {
      console.log('[rate-cv-status] D1 binding DB is missing.');
      return json({ ok: false, message: 'Something went wrong. Please try again later.' }, 500);
    }
    const email = new URL(request.url).searchParams.get('email');
    const counts = await getRateCvCounts(env, email);
    return json({
      ok: true,
      siteCap: counts.siteCap,
      siteUsed: counts.siteUsed,
      siteRemaining: counts.siteRemaining,
      emailUsed: counts.emailUsed,
      emailRemaining: counts.emailRemaining,
    }, 200);
  } catch (err) {
    console.log('[rate-cv-status] count query failed (is migrations/0006_cv_ratings.sql applied?)');
    return json({ ok: false, message: 'Something went wrong. Please try again later.' }, 500);
  }
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
