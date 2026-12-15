// Cloudflare Pages Function
// Handles POST /api/rate-cv
//
// "Rate Your CV" (Job Seekers section, Phase 2). The form on
// /job-seekers/rate-your-cv/ posts multipart form data:
//   cv                 — the CV file (DOCX or TXT, max 5 MB; a PDF
//                        is still accepted here too, see cv_text)
//   cv_text            — instead of `cv`: the text of a PDF CV, already
//                        extracted in the visitor's browser with PDF.js
//                        (max 60,000 characters). The page sends this
//                        for every PDF so the server never parses PDF
//                        bytes: PDF parsing here burned the Free plan's
//                        Worker CPU budget and got requests killed
//                        mid-flight. The text runs through the same
//                        readability gate as a server-extracted PDF.
//   email              — where the rating is sent
//   first_name         — required: the applicant's first name, max
//                        50 chars. Never stored in D1 and never
//                        logged; sent to Zoho Campaigns only when a
//                        newsletter box is ticked, so the list can
//                        address them by name.
//   target_job         — required: the job the applicant WANTS (their
//                        target title, not the current one), max 80 chars
//   target_companies   — optional: the companies they want to apply
//                        to (type / size, free text), max 300 chars
//   consent_newsletter — "1" when the jobs newsletter box was ticked
//   consent_courses    — "1" when the free courses box was ticked
//   cf-turnstile-response, plus a hidden honeypot "website".
//
// Flow: validate -> Turnstile -> extract the CV text IN MEMORY (or
// gate the browser-extracted cv_text) ->
// guards -> score against the fixed rubric (DeepSeek first, Groq as the
// automatic fallback when DeepSeek fails) -> email the result from
// cv@medjayjobs.com via ZeptoMail -> record email + score + date in
// D1 -> subscribe the email ONLY to the lists whose box was ticked
// (Zoho Campaigns lists "MEDJAY Jobs" and "MEDJAY Courses", added via
// the Campaigns API — see functions/_lib/zoho-campaigns.js) ->
// record the subscriber in the "MEDJAY Subscribers" Google Sheet
// on the same consent (see functions/_lib/subscribers-sheet.js).
//
// PRIVACY: the uploaded file, any cv_text and the CV text are never stored anywhere —
// no D1, no KV, no logs. D1 keeps only email, score and date
// (table cv_ratings, migrations/0006_cv_ratings.sql). The first name
// and the two target fields are applicant context for the scoring
// prompt and the result email only — they are never stored and never
// logged either. The first name is passed to Zoho Campaigns and to
// the Subscribers Sheet only when a newsletter box is ticked, so
// those lists hold the name.
//
// GUARDS: a cap on ratings per day across the site (env
// RATE_CV_SITE_CAP, default 100), and 1 rating per email per
// rolling 24 hours (soft launch). Both are checked against cv_ratings.
//
// CONSENT: the two boxes are separate and both start unticked. The
// rating email is sent either way — it is the thing the visitor asked
// for. A tick subscribes the email to that box's list only; no tick,
// no subscription.
//
// On preview / non-production hosts the request is validated (file or
// cv_text included) but nothing is scored, saved or sent — the normal success
// response is returned, as with /api/course-lead.
//
// SETUP REQUIRED (one-time, Cloudflare dashboard, Pages project ->
// Settings -> Environment variables):
//   DEEPSEEK_API_KEY — created by Steven on the DeepSeek platform.
//   GROQ_API_KEY   — created by Steven in the Groq console (free tier);
//                    the automatic fallback when DeepSeek fails. Optional:
//                    without it, a DeepSeek failure is just a failure.
//   ZEPTOMAIL_API_KEY — the Send Mail Token of the MEDJAY-CV-Rating
//                    mail agent in Zoho CPaaS (ZeptoMail); sends the
//                    result email. Without it the send fails (500 to
//                    the visitor, nothing recorded), like any send error.
//   ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET — Zoho Self Client credentials
//                    for the Campaigns consent list adds. The refresh
//                    token lives in D1 table oauth_tokens (stored once
//                    via /api/zoho-exchange). Optional overrides:
//                    CAMPAIGNS_JOBS_LISTKEY, CAMPAIGNS_COURSES_LISTKEY.
//                    Brevo is not used anywhere in this endpoint.
//   RATE_CV_SITE_CAP — optional: max ratings per Dubai calendar day
//                    across the site (resets at midnight Dubai time).
//                    Defaults to 100 when unset or not a positive number.
//   SUBSCRIBERS_SHEET_WEBHOOK_URL / SUBSCRIBERS_SHEET_TOKEN —
//                    optional: the "MEDJAY Subscribers" Google Sheet
//                    Apps Script web app and its shared secret. On
//                    consent the subscriber is recorded in the Sheet
//                    instantly (one row per person), so the count
//                    is always visible. Without them, recording is
//                    a silent no-op. See _lib/subscribers-sheet.js.
//   TURNSTILE_SECRET_KEY — already set for the exam endpoints.
// And migrations/0006_cv_ratings.sql must be run on D1 once.

import { extractCvText, gateBrowserPdfText, cvFileKind, MAX_CV_BYTES, MAX_CV_TEXT_INPUT_CHARS } from '../_lib/cv-extract.js';
import { scoreCv, sendResultEmail } from '../_lib/cv-rater.js';
import { addToCampaignsList } from '../_lib/zoho-campaigns.js';
import { recordSubscriber } from '../_lib/subscribers-sheet.js';
import { verifyTurnstile } from '../_lib/turnstile.js';
import { isProduction, logSkippedWrite } from '../_lib/env.js';
import { PER_EMAIL_LIMIT, siteDailyCap, isValidEmail, countEmailRecent, countSiteToday } from '../_lib/rate-cv-limits.js';

const FIRST_NAME_MAX = 50;
const TARGET_JOB_MAX = 80;
const TARGET_COMPANIES_MAX = 300;

// The wrapper exists so that NO failure in this endpoint can escape as
// an uncaught throw: Cloudflare answers those with a platform-level
// HTML error page (observed in production as a 502 with no JSON body,
// which the form can only show as a generic "Something went wrong").
// Any unexpected error becomes the JSON 500 below instead.
export async function onRequestPost(context) {
  const { request } = context;
  const wantsJson = (request.headers.get('Accept') || '').includes('application/json');
  try {
    return await handlePost(context, wantsJson);
  } catch (err) {
    console.log(`[rate-cv] unexpected error: ${err && err.message ? err.message : 'unknown'}.`);
    return reply(wantsJson, false, 'Something went wrong. Please try again later.', 500);
  }
}

async function handlePost(context, wantsJson) {
  const { request, env } = context;

  let form;
  try {
    form = await request.formData();
  } catch (err) {
    return reply(wantsJson, false, 'Invalid request.', 400);
  }

  const email = String(form.get('email') || '').trim().toLowerCase();
  const file = form.get('cv');
  const browserText = form.get('cv_text');
  const consentNewsletter = form.get('consent_newsletter') === '1';
  const consentCourses = form.get('consent_courses') === '1';
  const honeypot = String(form.get('website') || '').trim();

  // First name and the job wanted are required: without them
  // nothing is sent. cleanTargetField sanitises both the same way
  // it sanitises the target fields (whitespace collapsed, control
  // characters and prompt-marker text stripped, capped).
  const firstName = cleanTargetField(form.get('first_name'), FIRST_NAME_MAX);
  const targetJob = cleanTargetField(form.get('target_job'), TARGET_JOB_MAX);
  const targetCompanies = cleanTargetField(form.get('target_companies'), TARGET_COMPANIES_MAX);
  // The job is required, so the target block is always present now.
  const target = { job: targetJob, companies: targetCompanies };

  // Honeypot filled in: pretend it worked, do nothing at all.
  if (honeypot) {
    return reply(wantsJson, true, 'Your rating is on its way to your email.', 200);
  }

  if (!isValidEmail(email)) {
    return reply(wantsJson, false, 'Please enter a valid email address.', 400);
  }
  if (!firstName) {
    return reply(wantsJson, false, 'Please enter your first name.', 400);
  }
  if (!targetJob) {
    return reply(wantsJson, false, 'Please enter the job you want.', 400);
  }
  // Two ways in: a file upload (unchanged), or — only when no file
  // came with the request — the text of a PDF the browser already
  // extracted. Both then share every later step.
  const hasFile = !!file && typeof file !== 'string' && typeof file.arrayBuffer === 'function';
  const textPath = !hasFile && typeof browserText === 'string';
  if (textPath) {
    if (!browserText.trim()) {
      return reply(wantsJson, false, 'Please choose your CV file.', 400);
    }
    // Counted with line breaks as one character each: multipart form
    // encoding turns every "\n" the browser sends into "\r\n", which
    // must not push a CV over the cap.
    if (browserText.replace(/\r\n?/g, '\n').length > MAX_CV_TEXT_INPUT_CHARS) {
      return reply(wantsJson, false, 'That CV is too long to rate — its text is over 60,000 characters. Please upload a shorter CV.', 400);
    }
  } else {
    if (!hasFile) {
      return reply(wantsJson, false, 'Please choose your CV file.', 400);
    }
    if (!cvFileKind(file.name)) {
      return reply(wantsJson, false, 'Please upload a PDF, DOCX or TXT file.', 400);
    }
    if (file.size > MAX_CV_BYTES) {
      return reply(wantsJson, false, 'That file is over 5 MB. Please upload a smaller CV.', 400);
    }
  }

  const turnstile = await verifyTurnstile(request, env, form.get('cf-turnstile-response'));
  if (turnstile === 'missing') {
    return reply(wantsJson, false, 'Please complete the quick human check and try again.', 400);
  }
  if (turnstile === 'failed' || turnstile === 'error') {
    return reply(wantsJson, false, 'The human check did not pass. Please try again.', 403);
  }
  if (turnstile === 'unconfigured') {
    console.log('[rate-cv] TURNSTILE_SECRET_KEY is not set; cannot verify the human check.');
    return reply(wantsJson, false, 'Something went wrong. Please try again later.', 500);
  }

  // Extract in memory. The bytes and text are never stored or logged.
  // Browser-extracted PDF text skips extraction but not the gate: it
  // is held to the same readability check as a server-read PDF, and
  // fails with the same 422s below.
  let cvText;
  try {
    cvText = textPath
      ? gateBrowserPdfText(browserText)
      : await extractCvText(file.name, await file.arrayBuffer());
  } catch (err) {
    if (err && err.code === 'type') {
      return reply(wantsJson, false, 'Please upload a PDF, DOCX or TXT file.', 400);
    }
    if (err && err.code === 'garbled') {
      return reply(wantsJson, false, 'We could not read that PDF properly — its text came out garbled, which usually means it was exported with unusual fonts. Please upload the original DOCX, or save the PDF again from Word or Google Docs and try that.', 422);
    }
    return reply(wantsJson, false, 'We could not read any text from that file. If it is a scanned or image-only PDF, please upload the original DOCX or a text-based PDF instead.', 422);
  }

  // Preview / non-production: validated, but no scoring, no D1, no email.
  if (!isProduction(request)) {
    logSkippedWrite(request, 'CV rating');
    return reply(wantsJson, true, 'Your rating is on its way to your email.', 200);
  }

  if (!env.DB) {
    console.log('[rate-cv] D1 binding DB is missing.');
    return reply(wantsJson, false, 'Something went wrong. Please try again later.', 500);
  }
  if (!env.DEEPSEEK_API_KEY) {
    // Deploy-time secret, created by Steven on the DeepSeek platform.
    console.log('[rate-cv] DEEPSEEK_API_KEY is not set; the CV rater cannot score yet.');
    return reply(wantsJson, false, 'The CV rater is not switched on yet. Please try again later.', 500);
  }
  // No hard pre-check for the email keys any more: the result email
  // goes out via ZeptoMail and a missing ZEPTOMAIL_API_KEY is a send
  // failure like any other (see sendResultEmail), and the Zoho
  // Campaigns consent list adds at the end never fail a rating.

  // Guards: 1 rating per email per rolling 24 hours (soft launch), and a
  // site-wide daily cap (env RATE_CV_SITE_CAP, default 100) per Dubai
  // calendar day (resets at midnight Dubai time). The counts
  // come from functions/_lib/rate-cv-limits.js, the same helper that
  // feeds the page's counters (/api/rate-cv-status), so the two never
  // disagree. Checked in this order, email first.
  try {
    const recent = await countEmailRecent(env, email);
    if (recent >= PER_EMAIL_LIMIT) {
      return reply(wantsJson, false, 'This email has already had its free CV rating in the last 24 hours. You can rate again 24 hours after your first rating.', 429);
    }
    const today = await countSiteToday(env);
    if (today >= siteDailyCap(env)) {
      return reply(wantsJson, false, 'Today\'s free ratings are all used up. You can still get your rating — email your CV to steven@medjay.pro and we\'ll send it within 48 hours.', 429);
    }
  } catch (err) {
    console.log('[rate-cv] guard check failed (is migrations/0006_cv_ratings.sql applied?)');
    return reply(wantsJson, false, 'Something went wrong. Please try again later.', 500);
  }

  // DeepSeek scores first; on any failure scoreCv retries automatically
  // with Groq (same rubric, score computed server-side either way).
  // The applicant target, when given, goes to both providers alike.
  let rating;
  try {
    rating = await scoreCv(env.DEEPSEEK_API_KEY, env.GROQ_API_KEY, cvText, target);
  } catch (err) {
    console.log(`[rate-cv] scoring failed${err && err.status ? ` (HTTP ${err.status})` : ''}.`);
    // Cloudflare replaces 502 responses from this function with its own
    // plain "error code: 502" page (visitor never sees our message), so
    // handled failures use 500, which passes through untouched.
    return reply(wantsJson, false, 'Scoring hit a problem. Nothing was saved — please try again in a few minutes.', 500);
  }
  if (!rating) {
    console.log('[rate-cv] scoring returned unusable output.');
    return reply(wantsJson, false, 'Scoring hit a problem. Nothing was saved — please try again in a few minutes.', 500);
  }

  // The email IS the product: send first, and only record the rating
  // (which starts the daily guards) once the email actually went out.
  const sent = await sendResultEmail(env.ZEPTOMAIL_API_KEY, email, rating, { newsletter: consentNewsletter, target });
  if (sent !== 'ok') {
    console.log(`[rate-cv] result email failed: ${sent}.`);
    return reply(wantsJson, false, 'We scored your CV but the email did not go out. Nothing was saved — please try again in a few minutes.', 500);
  }

  try {
    await env.DB.prepare(
      'INSERT INTO cv_ratings (email, score, created_at) VALUES (?, ?, ?)'
    ).bind(email, rating.score, new Date().toISOString()).run();
  } catch (err) {
    // The visitor already has their rating; a missing guard row must
    // not turn their success into an error.
    console.log('[rate-cv] could not record the rating row after a successful send.');
  }

  // Subscriptions: each tick stands alone, and a Campaigns problem
  // here never fails a rating that has already been delivered
  // (addToCampaignsList never throws; it only returns false).
  if (consentNewsletter) {
    const ok = await addToCampaignsList(env, 'jobs', email, firstName);
    if (!ok) console.log('[rate-cv] newsletter subscribe failed.');
  }
  if (consentCourses) {
    const ok = await addToCampaignsList(env, 'courses', email, firstName);
    if (!ok) console.log('[rate-cv] courses subscribe failed.');
  }

  // Instant Sheet record, on the same consent: one row per person
  // in "MEDJAY Subscribers", so the count is always visible there.
  // Independent of Zoho above, and a Sheet problem never fails a
  // rating that has already been delivered.
  if (consentNewsletter || consentCourses) {
    const newsletter = consentNewsletter && consentCourses
      ? 'Jobs + Courses'
      : consentNewsletter ? 'Jobs' : 'Courses';
    const ok = await recordSubscriber(env, { firstName, email, newsletter, job: targetJob });
    if (!ok) console.log('[rate-cv] subscribers sheet record failed.');
  }

  return reply(wantsJson, true, 'Your rating is on its way to your email.', 200);
}

function reply(wantsJson, ok, message, status) {
  if (wantsJson) {
    return new Response(JSON.stringify({ ok, message }), {
      status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow">
<link rel="stylesheet" href="/assets/tokens.css">
<title>${ok ? 'Done' : 'Please try again'} | MEDJAY</title>
</head>
<body style="margin:0; background:var(--bg); color:var(--ink); font-family:Inter, system-ui, sans-serif;">
<main style="max-width:560px; margin:0 auto; padding:64px 20px;">
<h1 style="font-family:Georgia, serif; font-size:30px; margin:0 0 16px;">${escapeHtml(message)}</h1>
<p style="color:var(--ink-dim);">${ok ? 'Check your inbox in a few minutes — and your spam folder, just in case.' : 'Nothing was sent or saved.'}</p>
<p><a href="/job-seekers/rate-your-cv/" style="color:var(--accent-bright);">Back to Rate Your CV</a></p>
</main>
</body>
</html>`;
  return new Response(page, {
    status,
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' },
  });
}

// Applicant-typed target context: control characters become spaces
// and every whitespace run (newlines included) collapses to a single
// space, so the text can never break out of its delimited block in
// the scoring prompt or smuggle line breaks into the result email.
// The prompt's own BEGIN/END marker strings are stripped out of the
// value and every run of 3+ hyphens collapses to a single hyphen,
// so a hand-typed marker can neither spoof the end of the block nor
// be rebuilt from pieces; then the text is truncated to the field's
// cap. The result is used only as prompt context and in the result
// email — never stored, never logged.
function cleanTargetField(value, max) {
  return String(value || '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/--- BEGIN APPLICANT TARGET ---/gi, ' ')
    .replace(/--- END APPLICANT TARGET ---/gi, ' ')
    .replace(/-{3,}/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
