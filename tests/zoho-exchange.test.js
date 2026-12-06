// The TEMPORARY /api/zoho-exchange endpoint (Zoho Self Client grant
// code -> refresh token in D1 oauth_tokens). No live Zoho calls:
// fetch is mocked.

import test from 'node:test';
import assert from 'node:assert/strict';

import { makeD1 } from './d1-shim.js';
import { ctx } from './helpers.js';
import { onRequestGet, onRequestPost } from '../functions/api/zoho-exchange.js';

const URL_ = 'https://medjay.pro/api/zoho-exchange';
const ENV = (DB) => ({ DB, ZOHO_CLIENT_ID: 'test-client-id', ZOHO_CLIENT_SECRET: 'test-client-secret' });
const SECRET_REFRESH = 'secret-refresh-1000.abc';
const SECRET_ACCESS = 'secret-access-1000.xyz';

// Knobs, reset per test:
//   tokenBody   — JSON the token endpoint answers with
//   tokenStatus — its HTTP status (default 200; Zoho errors often come as 200 + {error})
//   listsBody / listsStatus / listsThrows — the getmailinglists answer
let mock = {};
let calls = [];
let logs = [];
let origFetch;
let origLog;

test.beforeEach(() => {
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
