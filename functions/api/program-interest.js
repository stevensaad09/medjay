// Cloudflare Pages Function
// Handles POST /api/program-interest
//
// Interest form on three program pages ("Request access" on the USA
// Self-Study page, "Request a proposal" on the USA Enterprise and Selling
// to Contractors pages). Emails the request to steven@medjay.pro through
// ZeptoMail (mail agent MEDJAY-Notifications, from
// notifications@medjayjobs.com), with the submitter as Reply-To.
// Nothing is stored in D1.
//
// Fields (JSON): program, name, email, job_title, country, team_size,
// plus workshops-only topic, format, language, company, preferred_date, message,
// turnstile_token, plus a hidden honeypot "website".
//
// Order: parse -> honeypot (fake success, nothing sent) -> validate ->
// preview / non-production (validated, nothing sent) -> Turnstile -> ZeptoMail.
// Field values are never logged and never put in a URL.
//
// SETUP: Cloudflare secrets ZEPTOMAIL_NOTIFY_API_KEY (the
// MEDJAY-Notifications Send Mail Token) and TURNSTILE_SECRET_KEY.
// A failed send answers 500, never 502/503 (Cloudflare replaces a
// Function's 502 with its own error page).

import { isProduction, logSkippedWrite } from '../_lib/env.js';
import { verifyTurnstile } from '../_lib/turnstile.js';
import { sendZeptoMail } from '../_lib/zeptomail.js';

const SEND_TO = 'steven@medjay.pro';
const SEND_FROM = { address: 'notifications@medjayjobs.com', name: 'MEDJAY Website' };

const HUB_TEAM_SIZES = ['Just me', '2–10', '11–50', '50–100', '100–200', '200+'];
const ENTERPRISE_TEAM_SIZES = ['Up to 25', '26–50', '51–100', 'Over 100'];

// Allowed programs, their display names and the team-size options shown on each page.
export const PROGRAMS = {
  'usa-real-estate': { name: 'MEDJAY Elite Training: USA Self-Study Edition', teamSizes: HUB_TEAM_SIZES },
  'usa-real-estate-enterprise': { name: 'MEDJAY Enterprise Brokerage Program: USA Edition', teamSizes: ENTERPRISE_TEAM_SIZES },
  'selling-to-contractors': { name: 'Selling to Contractors', teamSizes: HUB_TEAM_SIZES },
  'egypt-real-estate': { name: 'MEDJAY Elite Training: Egypt Self-Study Edition', teamSizes: HUB_TEAM_SIZES },
  'egypt-real-estate-enterprise': { name: 'MEDJAY Enterprise Brokerage Program: Egypt Edition', teamSizes: ['Up to 15', '16–30', '31–60', '61–120', 'Over 120'] },
  'workshops': { name: 'MEDJAY Workshops', teamSizes: ['5–10', '11–20', '21–30'] },
};

const MAX = { name: 100, email: 254, job_title: 100, country: 100, company: 120, message: 1000 };
const WORKSHOP_TOPICS = ['first-contact','discovering-needs','objection-handling-art','follow-up','upselling','angry-customers','negotiation','closing','buying-psychology','leading-sales-team','combine-two'];
const WORKSHOP_FORMATS = ['online', 'on-site'];
const WORKSHOP_LANGUAGES = ['English', 'Arabic'];

const MSG_OK = 'Thanks, we have your details.';
const MSG_ERROR = 'Something went wrong. Please try again.';
const MSG_UNCONFIGURED = 'Something went wrong. Please try again later, or email steven@medjay.pro.';

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return jsonResponse({ message: 'Invalid request.' }, 400);
  }
  if (!body || typeof body !== 'object') return jsonResponse({ message: 'Invalid request.' }, 400);

  const field = (k) => (typeof body[k] === 'string' ? body[k].trim() : '');
  const programSlug = field('program');
  const name = field('name');
  const email = field('email');
  const jobTitle = field('job_title');
  const country = field('country');
  const teamSize = field('team_size');
  const topic = field('topic');
  const format = field('format');
  const language = field('language');
  const company = field('company');
  const preferredDate = field('preferred_date');
  const message = field('message');
  const token = field('turnstile_token');

  const program = Object.prototype.hasOwnProperty.call(PROGRAMS, programSlug) ? PROGRAMS[programSlug] : null;
  if (!program) return jsonResponse({ message: 'Invalid request.' }, 400);

  // Honeypot filled in: pretend it worked, send nothing.
  if (field('website')) return jsonResponse({ message: MSG_OK }, 200);

  if (!name || !email || !jobTitle || !country || !teamSize) {
    return jsonResponse({ message: 'Please fill in all fields.' }, 400);
  }
  if (name.length > MAX.name || jobTitle.length > MAX.job_title || country.length > MAX.country || email.length > MAX.email) {
    return jsonResponse({ message: 'Invalid request.' }, 400);
  }
  if (!isValidEmail(email)) {
    return jsonResponse({ message: 'Please enter a valid email address.' }, 400);
  }
  if (!program.teamSizes.includes(teamSize)) {
    return jsonResponse({ message: 'Invalid request.' }, 400);
  }
  if (company.length > MAX.company || message.length > MAX.message) {
    return jsonResponse({ message: 'Invalid request.' }, 400);
  }
  if (programSlug === 'workshops') {
    if (!topic || !format || !language || !company) {
      return jsonResponse({ message: 'Please fill in all fields.' }, 400);
    }
    if (!WORKSHOP_TOPICS.includes(topic) || !WORKSHOP_FORMATS.includes(format) || !WORKSHOP_LANGUAGES.includes(language)) {
      return jsonResponse({ message: 'Invalid request.' }, 400);
    }
    if (preferredDate && !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
      return jsonResponse({ message: 'Invalid request.' }, 400);
    }
  }

  // Preview / non-production: validated, nothing sent.
  if (!isProduction(request)) {
    logSkippedWrite(request, 'program interest email');
    return jsonResponse({ message: MSG_OK }, 200);
  }

  const check = await verifyTurnstile(request, env, token);
  if (check === 'missing') return jsonResponse({ message: 'Please complete the verification challenge.' }, 400);
  if (check === 'failed') return jsonResponse({ message: 'Verification failed. Please try again.' }, 403);
  if (check === 'unconfigured') return jsonResponse({ message: MSG_UNCONFIGURED }, 500);
  if (check !== 'ok') return jsonResponse({ message: 'Verification failed. Please try again.' }, 500);

  if (!env.ZEPTOMAIL_NOTIFY_API_KEY) {
    return jsonResponse({ message: MSG_UNCONFIGURED }, 500);
  }

  const htmlContent = `
    <p><strong>Program:</strong> ${escapeHtml(program.name)}</p>
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Job title:</strong> ${escapeHtml(jobTitle)}</p>
    <p><strong>Country:</strong> ${escapeHtml(country)}</p>
    <p><strong>Team size:</strong> ${escapeHtml(teamSize)}</p>
    ${topic ? `<p><strong>Workshop topic:</strong> ${escapeHtml(topic)}</p>` : ''}
    ${format ? `<p><strong>Format:</strong> ${escapeHtml(format)}</p>` : ''}
    ${language ? `<p><strong>Language:</strong> ${escapeHtml(language)}</p>` : ''}
    ${company ? `<p><strong>Company:</strong> ${escapeHtml(company)}</p>` : ''}
    ${preferredDate ? `<p><strong>Preferred date:</strong> ${escapeHtml(preferredDate)}</p>` : ''}
    ${message ? `<p><strong>Message:</strong> ${escapeHtml(message)}</p>` : ''}
  `;

  try {
    const sent = await sendZeptoMail(env.ZEPTOMAIL_NOTIFY_API_KEY, {
      from: SEND_FROM,
      to: SEND_TO,
      replyTo: { address: email, name: oneLine(name) },
      subject: oneLine(`Program request: ${program.name} (${name})`),
      html: htmlContent,
    });
    if (sent) return jsonResponse({ message: MSG_OK }, 200);
    return jsonResponse({ message: MSG_ERROR }, 500);
  } catch (err) {
    return jsonResponse({ message: MSG_ERROR }, 500);
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Subjects and display names must be a single line.
function oneLine(str) {
  return String(str).replace(/[\r\n]+/g, ' ').slice(0, 200);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonResponse(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
