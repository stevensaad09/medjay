// Fake Pages Functions context + fetch mock for tests.
export function ctx({ url, body, env, params = {}, method = 'POST' }) {
  const waits = [];
  const init = { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' } };
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    request: new Request(url, init),
    env,
    params,
    waitUntil: (p) => waits.push(p),
    waits,
  };
}

// Records outbound calls; Turnstile succeeds unless token === 'bad'.
// ZeptoMail (cpaas.zoho.com) answers 201, the Zoho OAuth refresh hands
// out a fake access token and Campaigns listsubscribe answers success,
// unless opts.zeptoStatus / opts.campaignsStatus say otherwise. Fake
// values only — no real secret is ever needed.
export function mockFetch(opts = {}) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.includes('turnstile')) {
      const token = new URLSearchParams(init.body).get('response');
      return new Response(JSON.stringify({ success: token !== 'bad' }), { status: 200 });
    }
    if (u.includes('api.brevo.com')) return new Response('{}', { status: 201 });
    if (u.startsWith('https://cpaas.zoho.com/v1.1/email')) {
      const status = opts.zeptoStatus ?? 201;
      return new Response(status < 300 ? '{"message":"OK"}' : '{"error":"zepto error"}', { status });
    }
    if (u.startsWith('https://accounts.zoho.com/oauth/v2/token')) {
      return new Response(JSON.stringify({ access_token: 'fake-access-token', expires_in: 3600 }), { status: 200 });
    }
    if (u.startsWith('https://campaigns.zoho.com/api/v1.1/json/listsubscribe')) {
      const status = opts.campaignsStatus ?? 200;
      const body = status < 300 ? { status: 'success', message: 'User subscribed successfully.' } : { status: 'error', message: 'fail' };
      return new Response(JSON.stringify(body), { status });
    }
    throw new Error('unexpected fetch ' + u);
  };
  return { calls, restore: () => { globalThis.fetch = orig; } };
}

// Fake Zoho Campaigns wiring for a migrated test D1 (oauth_tokens row +
// client id/secret). Returns env fields to spread into a test env.
export function seedZohoCampaigns(DB) {
  DB.raw.prepare('INSERT INTO oauth_tokens (service, refresh_token, jobs_listkey, courses_listkey, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run('zoho_campaigns', 'fake-refresh-token', 'jobs-listkey', 'courses-listkey', new Date().toISOString());
  return { ZOHO_CLIENT_ID: 'test-client-id', ZOHO_CLIENT_SECRET: 'test-client-secret' };
}
