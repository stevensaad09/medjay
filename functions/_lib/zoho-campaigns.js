// Zoho Campaigns: the two Rate Your CV consent list adds (jobs
// newsletter, free courses). Not a route: exports no onRequest handlers.
//
// AUTH: Zoho "Self Client" OAuth. The long-lived refresh token sits in
// D1 (table oauth_tokens, row service = 'zoho_campaigns', stored once
// by the temporary /api/zoho-exchange endpoint). Each Worker isolate
// trades it for a short-lived access token and caches that in module
// scope until 60 s before it expires.
//
// Secrets / vars (Cloudflare Pages environment variables):
//   ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET — the Self Client credentials.
//   CAMPAIGNS_JOBS_LISTKEY, CAMPAIGNS_COURSES_LISTKEY — optional
//     overrides; without them the list keys stored in the oauth_tokens
//     row (looked up by name at exchange time) are used.
//
// RULES: nothing here throws and nothing here logs a token value. A
// list-add failure returns false and must never affect a rating.

const SERVICE = 'zoho_campaigns';
const TOKEN_URL = 'https://accounts.zoho.com/oauth/v2/token';
const LISTSUBSCRIBE_URL = 'https://campaigns.zoho.com/api/v1.1/json/listsubscribe';
const EXPIRY_MARGIN_MS = 60 * 1000;

// { token, expiresAt } — per isolate; never logged, never returned
// anywhere except to the caller of getZohoAccessToken.
let cached = null;

// Tests only: forget the cached access token.
export function _resetZohoTokenCache() {
  cached = null;
}

async function readRow(env) {
  try {
    if (!env || !env.DB) return null;
    return await env.DB.prepare(
      'SELECT refresh_token, jobs_listkey, courses_listkey FROM oauth_tokens WHERE service = ?'
    ).bind(SERVICE).first();
  } catch (err) {
    return null;
  }
}

// Zoho-supplied strings (status / message / error code) for the
// diagnostic only; capped, and never a token (token values are not in
// error bodies, and redactSecrets strips them anyway).
function zohoString(v) {
  if (typeof v === 'string') return v.slice(0, 300);
  if (typeof v === 'number') return String(v);
  return null;
}

// The token refresh with its outcome. { token } on success, else
// { token: null, http, zoho_status, zoho_message }. Never throws.
async function refreshAccessToken(env) {
  const fail = (http = null, zoho_status = null, zoho_message = null) => ({ token: null, http, zoho_status, zoho_message });
  try {
    if (cached && Date.now() < cached.expiresAt) return { token: cached.token, http: null, zoho_status: null, zoho_message: null };
    cached = null;
    if (!env || !env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET) return fail(null, null, 'ZOHO_CLIENT_ID / ZOHO_CLIENT_SECRET missing');
    const row = await readRow(env);
    if (!row || !row.refresh_token) return fail(null, null, 'no stored refresh token');
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: row.refresh_token,
        client_id: env.ZOHO_CLIENT_ID,
        client_secret: env.ZOHO_CLIENT_SECRET,
      }).toString(),
    });
    const data = await res.json().catch(() => null);
    const errStatus = redactSecrets(data ? zohoString(data.status) : null, row.refresh_token, env);
    const errMessage = redactSecrets(data ? (zohoString(data.error) ?? zohoString(data.message)) : 'non-JSON response', row.refresh_token, env);
    if (!res.ok) return fail(res.status, errStatus, errMessage);
    const token = data && typeof data.access_token === 'string' ? data.access_token : '';
    if (!token) return fail(res.status, errStatus, errMessage ?? 'no access_token');
    const expiresIn = Number(data.expires_in);
    const lifeMs = (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600) * 1000;
    // A lifetime shorter than the margin is used once and not cached.
    if (lifeMs > EXPIRY_MARGIN_MS) cached = { token, expiresAt: Date.now() + lifeMs - EXPIRY_MARGIN_MS };
    return { token, http: res.status, zoho_status: null, zoho_message: null };
  } catch (err) {
    return fail(null, null, 'request failed');
  }
}

// Returns a Zoho access token string, or null on any failure.
export async function getZohoAccessToken(env) {
  return (await refreshAccessToken(env)).token;
}

// 'jobs' -> CAMPAIGNS_JOBS_LISTKEY, else the stored jobs_listkey;
// anything else -> CAMPAIGNS_COURSES_LISTKEY, else courses_listkey.
// Null when neither exists.
export async function resolveListKey(env, which) {
  try {
    const jobs = which === 'jobs';
    const fromEnv = env && (jobs ? env.CAMPAIGNS_JOBS_LISTKEY : env.CAMPAIGNS_COURSES_LISTKEY);
    if (fromEnv) return String(fromEnv);
    const row = await readRow(env);
    const stored = row && (jobs ? row.jobs_listkey : row.courses_listkey);
    return stored ? String(stored) : null;
  } catch (err) {
    return null;
  }
}

// The full list-add chain with its outcome — the ONE implementation
// behind both addToCampaignsList and diagnoseAdd. Returns
// { ok, stage: 'listkey'|'token'|'subscribe', http, zoho_status,
// zoho_message, body_head, final_url, content_type, redirected }. No
// token value is ever placed in the result.
async function runAdd(env, which, email) {
  const out = (ok, stage, http = null, zoho_status = null, zoho_message = null, body_head = null, resp = {}) => ({
    ok, stage, http, zoho_status, zoho_message, body_head,
    final_url: resp.final_url ?? null, content_type: resp.content_type ?? null, redirected: resp.redirected ?? null,
  });
  let stage = 'listkey';
  try {
    const listkey = await resolveListKey(env, which);
    if (!listkey) return out(false, 'listkey', null, null, 'no list key');
    stage = 'token';
    const t = await refreshAccessToken(env);
    if (!t.token) return out(false, 'token', t.http, t.zoho_status, t.zoho_message);
    const token = t.token;
    stage = 'subscribe';
    // listkey + email as specified. contactinfo / resfmt are what
    // Zoho's published listsubscribe reference documents as the
    // contact parameter and the response format, so both are sent too.
    const params = new URLSearchParams({
      resfmt: 'JSON',
      listkey,
      email,
      contactinfo: JSON.stringify({ 'Contact Email': email }),
    });
    const res = await fetch(`${LISTSUBSCRIBE_URL}?${params.toString()}`, {
      method: 'POST',
      headers: { 'Authorization': `Zoho-oauthtoken ${token}`, 'Accept': 'application/json' },
    });
    if (res.status === 401) cached = null; // token revoked/expired early
    const raw = await res.text().catch(() => '');
    let data = null;
    try { data = JSON.parse(raw); } catch (e) { data = null; }
    const ok = !!(data && typeof data.status === 'string' && data.status.toLowerCase() === 'success');
    // TEMPORARY diagnostic: redact the WHOLE body first, then truncate,
    // so a secret straddling the 200-char cut can never leak partially.
    const bodyHead = (redactSecrets(String(raw ?? ''), token, env) || '').slice(0, 200);
    // TEMPORARY diagnostic: where the request actually ended up. Same
    // redact-then-truncate order as body_head.
    const rawUrl = typeof res.url === 'string' ? res.url : '';
    const rawType = res.headers && typeof res.headers.get === 'function' ? res.headers.get('content-type') : null;
    const resp = {
      final_url: rawUrl ? redactSecrets(rawUrl, token, env).slice(0, 200) : null,
      content_type: typeof rawType === 'string' ? redactSecrets(rawType, token, env).slice(0, 100) : null,
      redirected: res.redirected === true,
    };
    const zs = data ? zohoString(data.status) : null;
    const zm = data ? (zohoString(data.message) ?? zohoString(data.code) ?? zohoString(data.error)) : 'non-JSON response';
    return out(ok, 'subscribe', res.status, redactSecrets(zs, token, env), redactSecrets(zm, token, env), bodyHead, resp);
  } catch (err) {
    return out(false, stage, null, null, 'request failed');
  }
}

function redactSecrets(text, token, env) {
  if (typeof text !== 'string') return text;
  let s = text;
  for (const secret of [token, env && env.ZOHO_CLIENT_SECRET]) {
    if (secret && s.includes(secret)) s = s.split(secret).join('[redacted]');
  }
  return s;
}

// Subscribes one email to one Campaigns list. Call ONLY for a list
// whose consent box was ticked. Returns true/false; never throws.
export async function addToCampaignsList(env, which, email) {
  try {
    return (await runAdd(env, which, email)).ok;
  } catch (err) {
    return false;
  }
}

// TEMPORARY diagnostic (used by /api/zoho-exchange action "test-add"):
// the same chain as addToCampaignsList, reporting where it stopped and
// what Zoho said. { stage, zoho_status, zoho_message, http, body_head,
// final_url, content_type, redirected } — Zoho status/message/error-code
// strings, the first 200 chars of the raw listsubscribe body, and the
// listsubscribe response's final URL (200 chars) / content-type (100
// chars) / redirected flag — all secret-redacted, never a token value.
// The three response fields are null before the subscribe stage.
export async function diagnoseAdd(env, which, email) {
  const r = await runAdd(env, which, email);
  return {
    stage: r.stage, zoho_status: r.zoho_status, zoho_message: r.zoho_message, http: r.http, body_head: r.body_head,
    final_url: r.final_url, content_type: r.content_type, redirected: r.redirected,
  };
}
