// Cloudflare Pages Function
// Handles POST /api/customize-request
// Sends a transactional email via ZeptoMail (mail agent
// MEDJAY-Notifications, from notifications@medjayjobs.com) to
// steven@medjay.pro with the submitted "Customize Your Course" request,
// with the submitter as Reply-To.
//
// SETUP: Cloudflare secret ZEPTOMAIL_NOTIFY_API_KEY (the
// MEDJAY-Notifications Send Mail Token).
//
// The token never reaches the browser — it lives only here, server-side.
// Handled failures answer 500, never 502/503 (Cloudflare replaces a
// Function's 502 with its own error page).

import { isProduction, logSkippedWrite } from '../_lib/env.js';
import { sendZeptoMail } from '../_lib/zeptomail.js';

const SEND_TO = 'steven@medjay.pro';
const SEND_FROM = { address: 'notifications@medjayjobs.com', name: 'MEDJAY Website' };

export async function onRequestPost(context) {
  const { request, env } = context;

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return jsonResponse({ message: 'Invalid request.' }, 400);
  }

  const name = (body.name || '').trim();
  const email = (body.email || '').trim();
  const industry = (body.industry || '').trim();
  const industryDetail = (body.industryDetail || '').trim();
  const teamSize = (body.teamSize || '').trim();
  const need = (body.need || '').trim();

  if (!name || !email || !industry || !teamSize || !need) {
    return jsonResponse({ message: 'Please fill in all fields.' }, 400);
  }

  if (!isValidEmail(email)) {
    return jsonResponse({ message: 'Please enter a valid email address.' }, 400);
  }

  // Preview / non-production: do not send the email.
  if (!isProduction(request)) {
    logSkippedWrite(request, 'customize request email');
    return jsonResponse({ message: "Thanks — we'll be in touch shortly." }, 200);
  }

  if (!env.ZEPTOMAIL_NOTIFY_API_KEY) {
    return jsonResponse({ message: 'Server not configured. Please try again later.' }, 500);
  }

  const htmlContent = `
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Industry:</strong> ${escapeHtml(industry)}</p>
    ${industryDetail ? `<p><strong>Industry Detail:</strong> ${escapeHtml(industryDetail)}</p>` : ''}
    <p><strong>Team Size:</strong> ${escapeHtml(teamSize)}</p>
    <p><strong>What they need:</strong><br>${escapeHtml(need).replace(/\n/g, '<br>')}</p>
  `;

  try {
    const sent = await sendZeptoMail(env.ZEPTOMAIL_NOTIFY_API_KEY, {
      from: SEND_FROM,
      to: SEND_TO,
      replyTo: { address: email, name: name },
      subject: `Customize Request: ${name} (${industry})`,
      html: htmlContent,
    });

    if (sent) {
      return jsonResponse({ message: "Thanks — we'll be in touch shortly." }, 200);
    }

    return jsonResponse({ message: 'Something went wrong. Please try again.' }, 500);
  } catch (err) {
    return jsonResponse({ message: 'Something went wrong. Please try again.' }, 500);
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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
    headers: { 'Content-Type': 'application/json' },
  });
}
