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
//   target_job         — optional: the job the applicant WANTS (their
//                        target title, not the current one), max 80 chars
//   target_companies   — optional: the companies they want to apply
//                        to (type / size, free text), max 300 chars
//   consent_newsletter — "1" when the jobs newsletter box was ticked
//   consent_courses    — "1" when the free courses box was ticked
//   cf-turnstile-response, plus a hidden honeypot "website".
//
// Flow: validate -> Turnstile -> extract the CV text IN MEMORY (or
// gate the browser-extracted cv_text) ->
// guards -> score against the fixed rubric (Gemini first, Groq as the
// automatic fallback when Gemini fails) -> email the result from
// cv@medjayjobs.com via ZeptoMail -> record email + score + date in
// D1 -> subscribe the email ONLY to the lists whose box was ticked
// (58 = jobs newsletter, 57 = free courses list — still Brevo lists,
// added via the Brevo API; only the result email moved to ZeptoMail).
//
// PRIVACY: the uploaded file, any cv_text and the CV text are never stored anywhere —
// no D1, no KV, no logs. D1 keeps only email, score and date
// (table cv_ratings, migrations/0006_cv_ratings.sql). The two target
// fields are applicant context for the scoring prompt and the result
// email only — they are never stored and never logged either.
//
// GUARDS: a cap on ratings per day across the site (env
// RATE_CV_SITE_CAP, default 100), and up to 3 ratings per email per
// rolling 24 hours. Both are checked against cv_ratings.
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
//   GEMINI_API_KEY — created by Steven in Google AI Studio (free tier).
//   GROQ_API_KEY   — created by Steven in the Groq console (free tier);
//                    the automatic fallback when Gemini fails. Optional:
//                    without it, a Gemini failure is just a failure.
//   ZEPTOMAIL_API_KEY — the Send Mail Token of the MEDJAY-CV-Rating
//                    mail agent in Zoho CPaaS (ZeptoMail); sends the
//                    result email. Without it the send fails (500 to
//                    the visitor, nothing recorded), like any send error.
//   BREVO_API_KEY  — already set for /api/subscribe and /api/course-lead;
//                    here it only powers the consent list adds.
//   RATE_CV_SITE_CAP — optional: max ratings per day across the site.
//                    Defaults to 100 when unset or not a positive number.
//   TURNSTILE_SECRET_KEY — already set for the exam endpoints.
// And migrations/0006_cv_ratings.sql must be run on D1 once.

import { extractCvText, gateBrowserPdfText, cvFileKind, MAX_CV_BYTES, MAX_CV_TEXT_INPUT_CHARS } from '../_lib/cv-extract.js';
import { scoreCv, sendResultEmail, addToList, NEWSLETTER_LIST_ID, COURSES_LIST_ID } from '../_lib/cv-rater.js';
import { verifyTurnstile } from '../_lib/turnstile.js';
import { isProduction, logSkippedWrite } from '../_lib/env.js';

const PER_EMAIL_DAILY_LIMIT = 3;
const DEFAULT_SITE_DAILY_CAP = 100;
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
  // PROBE: stage-probe mode. Unknown/absent X-Probe values leave probe null = normal behaviour.
  const probeRaw = String(request.headers.get('X-Probe') || '').trim().toLowerCase(); // PROBE:
  const probe = PROBE_STAGES.has(probeRaw) ? probeRaw : null; // PROBE:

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

  // Optional applicant target: sanitised and capped here, used only
  // as scoring context (see cleanTargetField). Null when both fields
  // are empty, which keeps the scoring prompt and the email exactly
  // as they were before the fields existed.
  const targetJob = cleanTargetField(form.get('target_job'), TARGET_JOB_MAX);
  const targetCompanies = cleanTargetField(form.get('target_companies'), TARGET_COMPANIES_MAX);
  const target = (targetJob || targetCompanies) ? { job: targetJob, companies: targetCompanies } : null;

  // Honeypot filled in: pretend it worked, do nothing at all.
  if (honeypot) {
    return reply(wantsJson, true, 'Your rating is on its way to your email.', 200);
  }

  if (!isValidEmail(email)) {
    return reply(wantsJson, false, 'Please enter a valid email address.', 400);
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

  // TEMP-DIAG: Turnstile siteverify bypassed for end-to-end diagnosis (owner-ordered).
  // Restore by replacing the next line with:
  //   const turnstile = await verifyTurnstile(request, env, form.get('cf-turnstile-response'));
  const turnstile = 'ok'; // TEMP-DIAG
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
  if (probe === 'gate') return probeReply({ probe: 'gate-ok' }); // PROBE:
  if (probe === 'early502') return reply(wantsJson, false, 'probe-early-502-marker', 502); // PROBE:
  if (probe === 'early500') return reply(wantsJson, false, 'probe-early-500-marker', 500); // PROBE:

  // Preview / non-production: validated, but no scoring, no D1, no email.
  if (!isProduction(request)) {
    logSkippedWrite(request, 'CV rating');
    return reply(wantsJson, true, 'Your rating is on its way to your email.', 200);
  }

  if (!env.DB) {
    console.log('[rate-cv] D1 binding DB is missing.');
    return reply(wantsJson, false, 'Something went wrong. Please try again later.', 500);
  }
  if (!env.GEMINI_API_KEY) {
    // Deploy-time secret, created by Steven in Google AI Studio.
    console.log('[rate-cv] GEMINI_API_KEY is not set; the CV rater cannot score yet.');
    return reply(wantsJson, false, 'The CV rater is not switched on yet. Please try again later.', 500);
  }
  // No hard pre-check for the email keys any more: the result email
  // goes out via ZeptoMail and a missing ZEPTOMAIL_API_KEY is a send
  // failure like any other (see sendResultEmail), while BREVO_API_KEY
  // now only powers the consent list adds at the end, whose failures
  // have never failed a rating.

  // Guards: up to 3 ratings per email per rolling 24 hours, and a
  // site-wide daily cap (env RATE_CV_SITE_CAP, default 100).
  try {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const recent = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM cv_ratings WHERE email = ? AND created_at >= ?'
    ).bind(email, dayAgo).first();
    if (recent && recent.n >= PER_EMAIL_DAILY_LIMIT) {
      return reply(wantsJson, false, 'This email has already had 3 CV ratings in the last 24 hours. You can rate a CV up to 3 times a day per email — please come back tomorrow.', 429);
    }
    const dayStart = new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z';
    const today = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM cv_ratings WHERE created_at >= ?'
    ).bind(dayStart).first();
    if (today && today.n >= siteDailyCap(env)) {
      return reply(wantsJson, false, 'Today\'s free ratings are all used up. Please come back tomorrow.', 429);
    }
  } catch (err) {
    console.log('[rate-cv] guard check failed (is migrations/0006_cv_ratings.sql applied?)');
    return reply(wantsJson, false, 'Something went wrong. Please try again later.', 500);
  }
  if (probe === 'limits') return probeReply({ probe: 'limits-ok' }); // PROBE:

  // Gemini scores first; on any failure scoreCv retries automatically
  // with Groq (same rubric, score computed server-side either way).
  // The applicant target, when given, goes to both providers alike.
  let rating;
  try {
    rating = await scoreCv(env.GEMINI_API_KEY, env.GROQ_API_KEY, cvText, target);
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
  if (probe === 'scoring') return probeReply({ probe: 'scoring-ok', score: rating.score }); // PROBE:

  // The email IS the product: send first, and only record the rating
  // (which starts the daily guards) once the email actually went out.
  const sent = await sendResultEmail(env.ZEPTOMAIL_API_KEY, email, rating, { newsletter: consentNewsletter, target });
  if (probe === 'send') return probeReply({ probe: 'send-done', result: sent }); // PROBE: returns whatever sendResultEmail gave, ok or not; skips D1 insert + Brevo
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

  // Subscriptions: each tick stands alone, and a Brevo problem here
  // never fails a rating that has already been delivered.
  if (consentNewsletter) {
    const r = await addToList(env.BREVO_API_KEY, email, NEWSLETTER_LIST_ID);
    if (r !== 'ok') console.log(`[rate-cv] newsletter subscribe failed: ${r}.`);
  }
  if (consentCourses) {
    const r = await addToList(env.BREVO_API_KEY, email, COURSES_LIST_ID);
    if (r !== 'ok') console.log(`[rate-cv] courses subscribe failed: ${r}.`);
  }

  return reply(wantsJson, true, 'Your rating is on its way to your email.', 200);
}

// PROBE: begin probe helpers
const PROBE_STAGES = new Set(['gate', 'limits', 'scoring', 'send', 'early502', 'early500']); // PROBE:
function probeReply(body) { // PROBE:
  return new Response(JSON.stringify(body), { // PROBE:
    status: 200, // PROBE:
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, // PROBE:
  }); // PROBE:
} // PROBE:
// PROBE: end probe helpers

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
<title>${ok ? 'Done' : 'Please try again'} | MEDJAY</title>
</head>
<body style="margin:0; background:#0a1428; color:#f7f4ec; font-family:Inter, system-ui, sans-serif;">
<main style="max-width:560px; margin:0 auto; padding:64px 20px;">
<h1 style="font-family:Georgia, serif; font-size:30px; margin:0 0 16px;">${escapeHtml(message)}</h1>
<p style="color:#b7bccb;">${ok ? 'Check your inbox in a few minutes — and your spam folder, just in case.' : 'Nothing was sent or saved.'}</p>
<p><a href="/job-seekers/rate-your-cv/" style="color:#e8c572;">Back to Rate Your CV</a></p>
</main>
</body>
</html>`;
  return new Response(page, {
    status,
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' },
  });
}

// The site-wide daily cap comes from env RATE_CV_SITE_CAP so it can
// be raised (or lowered) from the Cloudflare dashboard without a
// deploy. Anything that is not a positive whole number — unset
// included — falls back to the default.
function siteDailyCap(env) {
  const n = Number.parseInt(env && env.RATE_CV_SITE_CAP, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_SITE_DAILY_CAP;
}

function isValidEmail(email) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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
