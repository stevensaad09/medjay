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

// Returns a Zoho access token string, or null on any failure.
export async function getZohoAccessToken(env) {
  try {
    if (cached && Date.now() < cached.expiresAt) return cached.token;
    cached = null;
    if (!env || !env.ZOHO_CLIENT_ID || !env.ZOHO_CLIENT_SECRET) return null;
    const row = await readRow(env);
    if (!row || !row.refresh_token) return null;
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
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const token = data && typeof data.access_token === 'string' ? data.access_token : '';
    if (!token) return null;
    const expiresIn = Number(data.expires_in);
    const lifeMs = (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600) * 1000;
    // A lifetime shorter than the margin is used once and not cached.
    if (lifeMs > EXPIRY_MARGIN_MS) cached = { token, expiresAt: Date.now() + lifeMs - EXPIRY_MARGIN_MS };
    return token;
  } catch (err) {
    return null;
  }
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

// Subscribes one email to one Campaigns list. Call ONLY for a list
// whose consent box was ticked. Returns true/false; never throws.
export async function addToCampaignsList(env, which, email) {
  try {
    const listkey = await resolveListKey(env, which);
    if (!listkey) return false;
    const token = await getZohoAccessToken(env);
    if (!token) return false;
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
    const data = await res.json().catch(() => null);
    return !!(data && typeof data.status === 'string' && data.status.toLowerCase() === 'success');
  } catch (err) {
    return false;
  }
}
