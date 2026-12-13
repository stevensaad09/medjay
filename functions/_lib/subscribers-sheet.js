// Subscribers Sheet: instant recording of newsletter subscribers
// into the "MEDJAY Subscribers" Google Sheet on Drive, so the count
// is always visible without opening Zoho. Not a route: exports no
// onRequest handlers.
//
// HOW: the Sheet carries a small Apps Script web app. On consent,
// /api/rate-cv POSTs one JSON record here; the script upserts by
// email (one row per person, newsletter lists merged), so the row
// count in the Sheet is the unique subscriber count.
//
// Secrets / vars (Cloudflare Pages environment variables):
//   SUBSCRIBERS_SHEET_WEBHOOK_URL — the Apps Script web app URL.
//   SUBSCRIBERS_SHEET_TOKEN — shared secret; the same value is the
//     SECRET constant inside the Apps Script. Set by Steven by hand
//     in both places; never in code, never logged.
// Without either var this is a silent no-op, so the site works
// before the Sheet side is switched on.
//
// RULES: nothing here throws and nothing here logs a token value or
// subscriber details. A recording failure returns false and must
// never affect a rating that has already been delivered.

export async function recordSubscriber(env, { firstName = '', email = '', newsletter = '', job = '' } = {}) {
  try {
    const url = env && env.SUBSCRIBERS_SHEET_WEBHOOK_URL;
    const token = env && env.SUBSCRIBERS_SHEET_TOKEN;
    if (!url || !token || !email || !newsletter) return false;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        first_name: firstName,
        email,
        newsletter,
        job,
      }),
      // Apps Script answers with a redirect to a one-time URL;
      // fetch follows it by default and the final body is JSON.
      redirect: 'follow',
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return !!(data && data.ok === true);
  } catch (err) {
    return false;
  }
}
