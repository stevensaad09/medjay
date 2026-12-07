// ZeptoMail (Zoho CPaaS) transactional send, shared by every endpoint
// that emails. Not a route: exports no onRequest handlers.
//
// This account is a Zoho CPaaS account, so the host is the one shown in
// the mail agents' own API sample code: POST https://cpaas.zoho.com/v1.1/email
// with the agent's Send Mail Token as "Authorization: Zoho-enczapikey <token>".
// Request shape per Zoho's API reference
// (zoho.com/cpaas/help/api/email-sending.html): from {address, name},
// to [{email_address: {address, name}}], reply_to [{address, name}],
// subject, htmlbody, textbody. A successful send answers HTTP 201.
//
// Tokens (Cloudflare Pages secrets), one per mail agent:
//   ZEPTOMAIL_API_KEY        — MEDJAY-CV-Rating, from cv@medjayjobs.com
//                              (Rate Your CV result email, cv-rater.js).
//   ZEPTOMAIL_NOTIFY_API_KEY — MEDJAY-Notifications, from
//                              notifications@medjayjobs.com (course-lead
//                              alert, exam certificate, customize request,
//                              program interest).
//
// RULES: nothing here throws, and no token value is ever logged or
// returned.

export const ZEPTOMAIL_URL = 'https://cpaas.zoho.com/v1.1/email';

// The CPaaS page shows the token as "Zoho-enczapikey ********", so a
// pasted secret may carry that literal prefix or stray whitespace /
// newlines. Trim, then strip ONE leading case-insensitive prefix.
// A clean token comes back unchanged.
export function normalizeZeptoToken(apiKey) {
  return String(apiKey).trim().replace(/^Zoho-enczapikey\s+/i, '').trim();
}

function addressee(v) {
  if (!v) return null;
  if (typeof v === 'string') return { address: v };
  const out = { address: v.address };
  if (v.name) out.name = v.name;
  return out;
}

// The send with its outcome: { ok, status, detail }. status is the HTTP
// status (null when no response); detail is Zoho's error body truncated
// to 300 chars ('' on success), or 'unconfigured' / 'network'. Never
// throws. Callers that only need yes/no use sendZeptoMail.
//
// message: { from, to, subject, html, text, replyTo }
//   from, to, replyTo — 'a@b.c' or { address, name }; to may be an array.
export async function sendZeptoMailDetailed(apiKey, message) {
  try {
    if (!apiKey) return { ok: false, status: null, detail: 'unconfigured' };
    const { from, to, subject, html, text, replyTo } = message || {};
    const body = {
      from: addressee(from),
      to: (Array.isArray(to) ? to : [to]).map((t) => ({ email_address: addressee(t) })),
      subject,
    };
    const reply = addressee(replyTo);
    if (reply) body.reply_to = [reply];
    if (html !== undefined) body.htmlbody = html;
    if (text !== undefined) body.textbody = text;
    const res = await fetch(ZEPTOMAIL_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Zoho-enczapikey ${normalizeZeptoToken(apiKey)}`,
      },
      body: JSON.stringify(body),
    });
    if (res.ok) return { ok: true, status: res.status, detail: '' };
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 300);
    } catch (err) {
      detail = '';
    }
    return { ok: false, status: res.status, detail };
  } catch (err) {
    return { ok: false, status: null, detail: 'network' };
  }
}

// Sends one email. Returns true on success, false on any failure
// (missing token, non-2xx, network). Never throws into the caller.
export async function sendZeptoMail(apiKey, message) {
  try {
    return (await sendZeptoMailDetailed(apiKey, message)).ok;
  } catch (err) {
    return false;
  }
}
