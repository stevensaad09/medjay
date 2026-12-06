// The TEMPORARY /api/zoho-exchange endpoint (Zoho Self Client grant
// code -> refresh token in D1 oauth_tokens). No live Zoho calls:
// fetch is mocked.

import test from 'node:test';
import assert from 'node:assert/strict';

import { makeD1 } from './d1-shim.js';
import { ctx } from './helpers.js';
import { onRequestGet, onRequestPost } from '../functions/api/zoho-exchange.js';
import { _resetZohoTokenCache } from '../functions/_lib/zoho-campaigns.js';

const URL_ = 'https://medjay.pro/api/zoho-exchange';
const ENV = (DB) => ({ DB, ZOHO_CLIENT_ID: 'test-client-id', ZOHO_CLIENT_SECRET: 'test-client-secret' });
const SECRET_REFRESH = 'secret-refresh-1000.abc';
const SECRET_ACCESS = 'secret-access-1000.xyz';

// Knobs, reset per test:
//   tokenBody   — JSON the token endpoint answers with
//   tokenStatus — its HTTP status (default 200; Zoho errors often come as 200 + {error})
//   listsBody / listsStatus / listsThrows — the getmailinglists answer
//   subBody / subStatus / subThrows / subUrl / subContentType / subRedirected — the listsubscribe answer
let mock = {};
let calls = [];
let logs = [];
let origFetch;
let origLog;

test.beforeEach(() => {
  _resetZohoTokenCache();
  mock = {};
  calls = [];
  logs = [];
  origFetch = globalThis.fetch;
  origLog = console.log;
  console.log = (...a) => logs.push(a.join(' '));
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u === 'https://accounts.zoho.com/oauth/v2/token') {
      const body = mock.tokenBody ?? { access_token: SECRET_ACCESS, refresh_token: SECRET_REFRESH, expires_in: 3600, api_domain: 'https://www.zohoapis.com', token_type: 'Bearer' };
      return new Response(JSON.stringify(body), { status: mock.tokenStatus ?? 200 });
    }
    if (u.startsWith('https://campaigns.zoho.com/api/v1.1/getmailinglists')) {
      if (mock.listsThrows) throw new Error('network down');
      const body = mock.listsBody ?? {
        status: 'success',
        list_of_details: [
          { listname: 'Other list', listkey: 'lk-other' },
          { listname: 'MEDJAY Jobs', listkey: 'lk-jobs' },
          { listname: 'MEDJAY Courses', listkey: 'lk-courses' },
        ],
      };
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: mock.listsStatus ?? 200 });
    }
    if (u.startsWith('https://campaigns.zoho.com/api/v1.1/json/listsubscribe')) {
      if (mock.subThrows) throw new Error('network down');
      const body = mock.subBody ?? { status: 'success', message: 'A confirmation email is sent to the user.', code: '0' };
      const res = new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status: mock.subStatus ?? 200,
        headers: { 'Content-Type': mock.subContentType ?? 'application/json;charset=UTF-8' },
      });
      // Response.url / .redirected are read-only getters; override per instance.
      if (mock.subUrl !== undefined) Object.defineProperty(res, 'url', { value: mock.subUrl });
      if (mock.subRedirected !== undefined) Object.defineProperty(res, 'redirected', { value: mock.subRedirected });
      return res;
    }
    throw new Error('unexpected fetch ' + u);
  };
});
test.afterEach(() => {
  globalThis.fetch = origFetch;
  console.log = origLog;
});

const post = (body, env, url = URL_) => onRequestPost(ctx({ url, body, env }));
const rows = (DB) => DB.raw.prepare('SELECT * FROM oauth_tokens').all().map((r) => ({ ...r }));
const tokenCalls = () => calls.filter((c) => c.url.startsWith('https://accounts.zoho.com'));
const listCalls = () => calls.filter((c) => c.url.includes('getmailinglists'));

function assertNoSecretsIn(text) {
  assert.ok(!text.includes(SECRET_REFRESH), 'refresh token leaked');
  assert.ok(!text.includes(SECRET_ACCESS), 'access token leaked');
}

test('zoho-exchange: file is marked TEMPORARY', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../functions/api/zoho-exchange.js', import.meta.url), 'utf8');
  assert.match(src.split('\n')[0], /TEMPORARY single-use OAuth exchange — remove after the token is stored/);
});

test('zoho-exchange: GET serves a minimal form that POSTs {code} to the same path', async () => {
  const res = await onRequestGet(ctx({ url: URL_, method: 'GET' }));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Content-Type'), /text\/html/);
  const html = await res.text();
  assert.equal((html.match(/<input\b/g) || []).length, 1);
  assert.equal((html.match(/<button\b/g) || []).length, 1);
  assert.match(html, /location\.pathname/);
  assert.match(html, /method: 'POST'/);
  assert.match(html, /JSON\.stringify\(\{ code:/);
});

test('zoho-exchange: success stores the row and returns ONLY {ok:true}', async () => {
  const DB = makeD1();
  const res = await post({ code: '1000.grant-code' }, ENV(DB));
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { ok: true });
  assertNoSecretsIn(text);
  assertNoSecretsIn(logs.join('\n'));

  // The exchange request: Self Client flow, no redirect_uri.
  assert.equal(tokenCalls().length, 1);
  assert.equal(tokenCalls()[0].init.method, 'POST');
  const form = new URLSearchParams(tokenCalls()[0].init.body);
  assert.equal(form.get('grant_type'), 'authorization_code');
  assert.equal(form.get('code'), '1000.grant-code');
  assert.equal(form.get('client_id'), 'test-client-id');
  assert.equal(form.get('client_secret'), 'test-client-secret');
  assert.equal(form.has('redirect_uri'), false);

  // The list lookup uses the fresh access token.
  assert.equal(listCalls().length, 1);
  assert.equal(listCalls()[0].url, 'https://campaigns.zoho.com/api/v1.1/getmailinglists?scope=E7&resfmt=JSON');
  assert.equal(listCalls()[0].init.headers.Authorization, `Zoho-oauthtoken ${SECRET_ACCESS}`);

  const r = rows(DB);
  assert.equal(r.length, 1);
  assert.equal(r[0].service, 'zoho_campaigns');
  assert.equal(r[0].refresh_token, SECRET_REFRESH);
  assert.equal(r[0].jobs_listkey, 'lk-jobs');
  assert.equal(r[0].courses_listkey, 'lk-courses');
  assert.ok(!Number.isNaN(Date.parse(r[0].updated_at)));
  assert.match(r[0].updated_at, /^\d{4}-\d\d-\d\dT.*Z$/);
});

test('zoho-exchange: list keys are found in any array shape; failures leave them NULL', async () => {
  // Nested / differently named wrapper.
  let DB = makeD1();
  mock.listsBody = { response: { data: [{ list_name: 'MEDJAY Courses', listkey: 'k-c' }, { listname: 'MEDJAY Jobs', listkey: 'k-j' }] } };
  assert.equal((await post({ code: 'c' }, ENV(DB))).status, 200);
  assert.equal(rows(DB)[0].jobs_listkey, 'k-j');
  assert.equal(rows(DB)[0].courses_listkey, 'k-c');

  for (const [name, m] of [
    ['network error', { listsThrows: true }],
    ['non-JSON', { listsBody: '<html>nope</html>' }],
    ['HTTP 401', { listsStatus: 401, listsBody: { status: 'error' } }],
    ['no matching names', { listsBody: { list_of_details: [{ listname: 'medjay jobs', listkey: 'x' }] } }],
  ]) {
    mock = m;
    DB = makeD1();
    const res = await post({ code: 'c' }, ENV(DB));
    assert.equal(res.status, 200, name);
    assert.deepEqual(await res.json(), { ok: true }, name);
    const r = rows(DB);
    assert.equal(r.length, 1, name);
    assert.equal(r[0].refresh_token, SECRET_REFRESH, name);
    assert.equal(r[0].jobs_listkey, null, name);
    assert.equal(r[0].courses_listkey, null, name);
  }
});

test('zoho-exchange: an existing row -> 409 already connected, no Zoho call, row untouched', async () => {
  const DB = makeD1();
  DB.raw.prepare('INSERT INTO oauth_tokens (service, refresh_token, jobs_listkey, courses_listkey, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run('zoho_campaigns', 'old-refresh', 'a', 'b', '2026-12-01T00:00:00.000Z');
  const before = rows(DB);
  const res = await post({ code: 'c' }, ENV(DB));
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { ok: false, message: 'already connected' });
  assert.equal(calls.length, 0);
  assert.deepEqual(rows(DB), before);
});

test('zoho-exchange: Zoho error -> 500 {ok:false} (never 502) and nothing stored', async () => {
  for (const [name, m] of [
    ['200 + error body', { tokenBody: { error: 'invalid_code' } }],
    ['HTTP 400', { tokenStatus: 400, tokenBody: { error: 'invalid_client' } }],
    ['access token but no refresh token', { tokenBody: { access_token: SECRET_ACCESS, expires_in: 3600 } }],
  ]) {
    mock = m;
    logs = [];
    const DB = makeD1();
    const res = await post({ code: 'c' }, ENV(DB));
    assert.equal(res.status, 500, name);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { ok: false }, name);
    assertNoSecretsIn(text);
    assertNoSecretsIn(logs.join('\n'));
    assert.equal(rows(DB).length, 0, name);
    assert.equal(listCalls().length, 0, name);
  }
});

test('zoho-exchange: bad input, missing config and preview hosts store nothing', async () => {
  const DB = makeD1();
  assert.equal((await post({}, ENV(DB))).status, 400);
  assert.equal((await post({ code: '   ' }, ENV(DB))).status, 400);
  assert.equal((await post('not json', ENV(DB))).status, 400);
  assert.equal((await post({ code: 'c' }, { DB })).status, 500);
  assert.equal((await post({ code: 'c' }, ENV(DB), 'https://abc.medjay.pages.dev/api/zoho-exchange')).status, 403);
  assert.equal(calls.length, 0);
  assert.equal(rows(DB).length, 0);
});

// ---- TEMPORARY diagnostic action: {action:"test-add", which, email} ----

const STORED_REFRESH = 'stored-refresh-1000.def';
function connectedDB() {
  const DB = makeD1();
  DB.raw.prepare('INSERT INTO oauth_tokens (service, refresh_token, jobs_listkey, courses_listkey, updated_at) VALUES (?, ?, ?, ?, ?)')
    .run('zoho_campaigns', STORED_REFRESH, 'lk-jobs', 'lk-courses', '2026-12-01T00:00:00.000Z');
  return DB;
}
const subCalls = () => calls.filter((c) => c.url.includes('/json/listsubscribe'));
function assertNoTokensIn(text) {
  assertNoSecretsIn(text);
  assert.ok(!text.includes(STORED_REFRESH), 'stored refresh token leaked');
  assert.ok(!text.includes('test-client-secret'), 'client secret leaked');
}

test('zoho-exchange test-add: returns Zoho status/message on a mocked listsubscribe error', async () => {
  const DB = connectedDB();
  const before = rows(DB);
  mock.subBody = { status: 'error', message: 'Invalid list key', code: '2001' };
  const res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(DB));
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { stage: 'subscribe', zoho_status: 'error', zoho_message: 'Invalid list key', http: 200, body_head: JSON.stringify(mock.subBody), final_url: null, content_type: 'application/json;charset=UTF-8', redirected: false });
  assertNoTokensIn(text);
  assertNoTokensIn(logs.join('\n'));

  // The SAME request addToCampaignsList makes: refresh with the stored
  // token, then listsubscribe to the jobs list with the fresh access token.
  assert.equal(tokenCalls().length, 1);
  const form = new URLSearchParams(tokenCalls()[0].init.body);
  assert.equal(form.get('grant_type'), 'refresh_token');
  assert.equal(form.get('refresh_token'), STORED_REFRESH);
  assert.equal(subCalls().length, 1);
  const u = new URL(subCalls()[0].url);
  assert.equal(u.searchParams.get('listkey'), 'lk-jobs');
  assert.equal(u.searchParams.get('email'), 'probe@example.com');
  assert.equal(u.searchParams.get('resfmt'), 'JSON');
  assert.equal(subCalls()[0].init.method, 'POST');
  assert.equal(subCalls()[0].init.headers.Authorization, `Zoho-oauthtoken ${SECRET_ACCESS}`);
  assert.deepEqual(rows(DB), before, 'diagnostic never writes the token row');
  assert.equal(listCalls().length, 0);
});

test('zoho-exchange test-add: HTTP error status and success are reported; courses uses its own list', async () => {
  let DB = connectedDB();
  mock.subStatus = 401;
  mock.subBody = { status: 'error', code: 'INVALID_OAUTHTOKEN' };
  let res = await post({ action: 'test-add', which: 'courses', email: 'probe@example.com' }, ENV(DB));
  assert.deepEqual(await res.json(), { stage: 'subscribe', zoho_status: 'error', zoho_message: 'INVALID_OAUTHTOKEN', http: 401, body_head: '{"status":"error","code":"INVALID_OAUTHTOKEN"}', final_url: null, content_type: 'application/json;charset=UTF-8', redirected: false });
  assert.equal(new URL(subCalls()[0].url).searchParams.get('listkey'), 'lk-courses');

  _resetZohoTokenCache();
  mock = {};
  DB = connectedDB();
  res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(DB));
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { stage: 'subscribe', zoho_status: 'success', zoho_message: 'A confirmation email is sent to the user.', http: 200, body_head: '{"status":"success","message":"A confirmation email is sent to the user.","code":"0"}', final_url: null, content_type: 'application/json;charset=UTF-8', redirected: false });
  assertNoTokensIn(text);
});

test('zoho-exchange test-add: stops at the token stage when the refresh fails', async () => {
  for (const [name, m, expected] of [
    ['200 + error body', { tokenBody: { error: 'invalid_code' } }, { stage: 'token', zoho_status: null, zoho_message: 'invalid_code', http: 200, body_head: null, final_url: null, content_type: null, redirected: null }],
    ['HTTP 400', { tokenStatus: 400, tokenBody: { error: 'invalid_client' } }, { stage: 'token', zoho_status: null, zoho_message: 'invalid_client', http: 400, body_head: null, final_url: null, content_type: null, redirected: null }],
    ['echoed secret is redacted', { tokenBody: { error: `bad ${STORED_REFRESH} test-client-secret` } }, { stage: 'token', zoho_status: null, zoho_message: 'bad [redacted] [redacted]', http: 200, body_head: null, final_url: null, content_type: null, redirected: null }],
  ]) {
    _resetZohoTokenCache();
    mock = m;
    calls = [];
    logs = [];
    const res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()));
    assert.equal(res.status, 200, name);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), expected, name);
    assertNoTokensIn(text);
    assertNoTokensIn(logs.join('\n'));
    assert.equal(subCalls().length, 0, name);
  }
});

test('zoho-exchange test-add: no stored row stops at listkey; bad input and preview hosts are rejected', async () => {
  let res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(makeD1()));
  assert.deepEqual(await res.json(), { stage: 'listkey', zoho_status: null, zoho_message: 'no list key', http: null, body_head: null, final_url: null, content_type: null, redirected: null });
  assert.equal(calls.length, 0);

  const DB = connectedDB();
  assert.equal((await post({ action: 'nope' }, ENV(DB))).status, 400);
  assert.equal((await post({ action: 'test-add', which: 'other', email: 'a@b.co' }, ENV(DB))).status, 400);
  assert.equal((await post({ action: 'test-add', which: 'jobs', email: 'not-an-email' }, ENV(DB))).status, 400);
  assert.equal((await post({ action: 'test-add', which: 'jobs', email: 'a@b.co' }, ENV(DB), 'https://abc.medjay.pages.dev/api/zoho-exchange')).status, 403);
  assert.equal(calls.length, 0);
});

test('zoho-exchange test-add: body_head carries the raw listsubscribe body, truncated at 200 chars and redacted', async () => {
  // Non-JSON 200 answer (the live finding): body_head shows what Zoho said.
  mock.subBody = '<html><body>Zoho says: please re-authorise</body></html>';
  let res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()));
  let out = await res.json();
  assert.equal(out.stage, 'subscribe');
  assert.equal(out.http, 200);
  assert.equal(out.zoho_message, 'non-JSON response');
  assert.equal(out.body_head, mock.subBody);

  // Long body: exactly the first 200 characters.
  _resetZohoTokenCache();
  mock = { subBody: 'A'.repeat(150) + 'B'.repeat(150) };
  res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()));
  out = await res.json();
  assert.equal(out.body_head.length, 200);
  assert.equal(out.body_head, 'A'.repeat(150) + 'B'.repeat(50));

  // Secrets echoed in the body are redacted — including one that would
  // straddle the 200-char cut (redaction runs before truncation).
  _resetZohoTokenCache();
  mock = { subBody: `token=${SECRET_ACCESS} secret=test-client-secret ` + 'x'.repeat(150) + SECRET_ACCESS + 'tail' };
  logs = [];
  res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()));
  const text = await res.text();
  out = JSON.parse(text);
  assert.ok(out.body_head.startsWith('token=[redacted] secret=[redacted] '), out.body_head);
  assert.ok(out.body_head.length <= 200);
  assertNoTokensIn(text);
  assert.ok(!text.includes(SECRET_ACCESS.slice(0, 10)), 'partial access token leaked at the cut');
  assertNoTokensIn(logs.join('\n'));
});

test('zoho-exchange test-add: reports final_url, content_type and redirected of the listsubscribe response', async () => {
  // The live symptom: authenticated call ends on an HTML 200 page.
  mock = {
    subBody: '<html><body>Sign in</body></html>',
    subUrl: 'https://accounts.zoho.com/signin?servicename=ZohoCampaigns',
    subContentType: 'text/html;charset=UTF-8',
    subRedirected: true,
  };
  const res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()));
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.stage, 'subscribe');
  assert.equal(out.http, 200);
  assert.equal(out.final_url, 'https://accounts.zoho.com/signin?servicename=ZohoCampaigns');
  assert.equal(out.content_type, 'text/html;charset=UTF-8');
  assert.equal(out.redirected, true);
  assert.ok(logs.some((l) => l.includes('redirected=true')));
});

test('zoho-exchange test-add: final_url is redacted before truncation to 200 chars; content_type capped at 100', async () => {
  // Secrets in the final URL (incl. one straddling the 200-char cut) never leak.
  const prefix = `https://campaigns.zoho.com/x?t=${SECRET_ACCESS}&s=test-client-secret&p=`;
  const longUrl = prefix + 'y'.repeat(200 - prefix.length - 5) + SECRET_ACCESS + '&tail=' + 'z'.repeat(100);
  mock = { subUrl: longUrl, subContentType: 'text/html; ' + 'q'.repeat(200), subRedirected: false, subBody: '<html></html>' };
  logs = [];
  const res = await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()));
  const text = await res.text();
  const out = JSON.parse(text);
  assert.ok(out.final_url.startsWith('https://campaigns.zoho.com/x?t=[redacted]&s=[redacted]&p='), out.final_url);
  assert.equal(out.final_url.length, 200);
  assert.equal(out.content_type.length, 100);
  assert.ok(out.content_type.startsWith('text/html; q'));
  assert.equal(out.redirected, false);
  assertNoTokensIn(text);
  assert.ok(!text.includes(SECRET_ACCESS.slice(0, 10)), 'partial access token leaked at the cut');
  assertNoTokensIn(logs.join('\n'));

  // Exactly-at-limit URL with no secrets is returned unchanged.
  _resetZohoTokenCache();
  const exact = 'https://campaigns.zoho.com/' + 'u'.repeat(200 - 27);
  mock = { subUrl: exact };
  const out2 = await (await post({ action: 'test-add', which: 'jobs', email: 'probe@example.com' }, ENV(connectedDB()))).json();
  assert.equal(out2.final_url, exact);
  assert.equal(out2.final_url.length, 200);
});

test('zoho-exchange test-add: addToCampaignsList still returns only true/false', async () => {
  const { addToCampaignsList } = await import('../functions/_lib/zoho-campaigns.js');
  const env = ENV(connectedDB());
  mock = { subBody: '<html>not json</html>' };
  assert.equal(await addToCampaignsList(env, 'jobs', 'probe@example.com'), false);
  _resetZohoTokenCache();
  mock = {};
  assert.equal(await addToCampaignsList(env, 'jobs', 'probe@example.com'), true);
});
