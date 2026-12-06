// TEMPORARY single-use OAuth exchange — remove after the token is stored.
//
// Cloudflare Pages Function: GET/POST /api/zoho-exchange
//
// Zoho Self Client flow: the owner generates a grant code in the Zoho
// API Console (Self Client -> Generate Code, scopes for Campaigns),
// opens this page, pastes the code and submits. The POST trades the
// code for a refresh token, looks up the "MEDJAY Jobs" / "MEDJAY
// Courses" list keys (best effort), and stores one row in D1
// oauth_tokens (service = 'zoho_campaigns'). Once that row exists
// every further POST gets 409 — so this cannot overwrite the stored
// token — and the file should be deleted.
//
// SECURITY: no token value is ever returned or logged. The response is
// {ok:true} or {ok:false[, message]} only.
//
// Preview deployments share the production D1 database (see
// functions/_lib/env.js), so the write only happens on medjay.pro.

import { isProduction } from '../_lib/env.js';
import { diagnoseAdd } from '../_lib/zoho-campaigns.js';

const SERVICE = 'zoho_campaigns';
const TOKEN_URL = 'https://accounts.zoho.com/oauth/v2/token';
const LISTS_URL = 'https://campaigns.zoho.com/api/v1.1/getmailinglists?scope=E7&resfmt=JSON';
const JOBS_LIST_NAME = 'MEDJAY Jobs';
const COURSES_LIST_NAME = 'MEDJAY Courses';

const PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="robots" content="noindex, nofollow">
<title>Zoho Campaigns connect</title>
</head>
<body>
<h1>Zoho Campaigns connect</h1>
<p>Paste the Self Client grant code and submit once.</p>
<input id="code" type="text" autocomplete="off" size="60">
<button id="go" type="button">Connect</button>
<p id="out"></p>
<script>
document.getElementById('go').addEventListener('click', async function () {
  var out = document.getElementById('out');
  out.textContent = 'Working...';
  try {
    var res = await fetch(location.pathname, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ code: document.getElementById('code').value.trim() })
    });
    var data = await res.json().catch(function () { return {}; });
    out.textContent = res.status + ' ' + JSON.stringify(data);
  } catch (e) {
    out.textContent = 'Request failed.';
  }
});
</script>
</body>
</html>`;

export async function onRequestGet() {
  return new Response(PAGE, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

export async function onRequestPost(context) {
  try {
    return await handlePost(context);
  } catch (err) {
    // No detail: the error could carry request/response data.
    console.log('[zoho-exchange] unexpected error.');
    return json({ ok: false }, 500);
  }
}

async function handlePost({ request, env }) {
  if (!isProduction(request)) {
    return json({ ok: false, message: 'production only' }, 403);
  }
  if (!env.DB || !env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET) {
    console.log('[zoho-exchange] DB binding or ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET missing.');
    return json({ ok: false, message: 'not configured' }, 500);
  }

  let body;
  try {
    body = await request.json();
  } catch (err) {
    return json({ ok: false, message: 'invalid request' }, 400);
  }
  // TEMPORARY diagnostic: {action:"test-add", which, email} runs the
  // production list-add chain (lib diagnoseAdd) and reports where it
  // stopped and what Zoho said. Zoho strings only — never a token.
  if (body && typeof body === 'object' && body.action !== undefined) {
    return await handleAction(body, env);
  }
  const code = body && typeof body.code === 'string' ? body.code.trim() : '';
  if (!code) return json({ ok: false, message: 'code required' }, 400);

  const existing = await env.DB.prepare('SELECT service FROM oauth_tokens WHERE service = ?').bind(SERVICE).first();
  if (existing) return json({ ok: false, message: 'already connected' }, 409);

  // Self Client flow: no redirect_uri.
  let tokens = null;
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: env.ZOHO_CLIENT_ID,
        client_secret: env.ZOHO_CLIENT_SECRET,
      }).toString(),
    });
    tokens = await res.json().catch(() => null);
  } catch (err) {
    tokens = null;
  }
  const refreshToken = tokens && typeof tokens.refresh_token === 'string' ? tokens.refresh_token : '';
  if (!refreshToken) {
    // Zoho's own error code (e.g. "invalid_code") is safe to log; it is
    // not a token.
    const zohoError = tokens && typeof tokens.error === 'string' ? tokens.error.slice(0, 60) : 'no refresh_token';
    console.log(`[zoho-exchange] exchange failed: ${zohoError}.`);
    // NEVER 502 here: Cloudflare replaces this project's 502 responses
    // with its own "error code: 502" page. Handled failures use 500.
    return json({ ok: false }, 500);
  }
  const accessToken = typeof tokens.access_token === 'string' ? tokens.access_token : '';

  const keys = accessToken ? await findListKeys(accessToken) : { jobs: null, courses: null };

  try {
    await env.DB.prepare(
      'INSERT INTO oauth_tokens (service, refresh_token, jobs_listkey, courses_listkey, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).bind(SERVICE, refreshToken, keys.jobs, keys.courses, new Date().toISOString()).run();
  } catch (err) {
    // Most likely a concurrent submit won the PRIMARY KEY race.
    console.log('[zoho-exchange] could not store the token row.');
    return json({ ok: false }, 500);
  }

  console.log(`[zoho-exchange] connected; jobs list key ${keys.jobs ? 'found' : 'not found'}, courses list key ${keys.courses ? 'found' : 'not found'}.`);
  return json({ ok: true }, 200);
}

async function handleAction(body, env) {
  if (body.action !== 'test-add') return json({ ok: false, message: 'unknown action' }, 400);
  const which = body.which;
  if (which !== 'jobs' && which !== 'courses') return json({ ok: false, message: 'which must be jobs or courses' }, 400);
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ ok: false, message: 'valid email required' }, 400);
  }
  const d = await diagnoseAdd(env, which, email);
  const result = { stage: d.stage, zoho_status: d.zoho_status, zoho_message: d.zoho_message, http: d.http, body_head: d.body_head,
    final_url: d.final_url, content_type: d.content_type, redirected: d.redirected };
  console.log(`[zoho-exchange] test-add ${which}: stage=${result.stage} http=${result.http} zoho_status=${result.zoho_status} redirected=${result.redirected}.`);
  return json(result, 200);
}

// Best effort: any failure leaves both keys null.
async function findListKeys(accessToken) {
  const keys = { jobs: null, courses: null };
  try {
    const res = await fetch(LISTS_URL, {
      method: 'GET',
      headers: { 'Authorization': `Zoho-oauthtoken ${accessToken}`, 'Accept': 'application/json' },
    });
    const data = await res.json().catch(() => null);
    for (const entry of collectObjects(data)) {
      const name = String(entry.listname ?? entry.list_name ?? entry.listName ?? entry.name ?? '').trim();
      const key = entry.listkey ?? entry.list_key ?? entry.listKey;
      if (!key || typeof key !== 'string') continue;
      if (name === JOBS_LIST_NAME && !keys.jobs) keys.jobs = key;
      if (name === COURSES_LIST_NAME && !keys.courses) keys.courses = key;
    }
  } catch (err) {
    return { jobs: null, courses: null };
  }
  return keys;
}

// Every object found inside any array anywhere in the JSON (depth-capped),
// so the parser does not depend on the exact wrapper key Zoho uses.
function collectObjects(value, depth = 0, out = []) {
  if (depth > 6 || value === null || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) out.push(item);
      collectObjects(item, depth + 1, out);
    }
  } else {
    for (const v of Object.values(value)) collectObjects(v, depth + 1, out);
  }
  return out;
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}
