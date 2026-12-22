// POST /api/program-interest: the interest form on the USA Self-Study,
// USA Enterprise and Selling to Contractors pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ctx, mockFetch } from './helpers.js';
import { onRequestPost, PROGRAMS } from '../functions/api/program-interest.js';

const PROD = 'https://medjay.pro/api/program-interest';
const PREVIEW = 'https://abc123.medjay.pages.dev/api/program-interest';
// BREVO_API_KEY stays in the env on purpose: the endpoint must ignore it.
const ENV = { TURNSTILE_SECRET_KEY: 'test-secret', ZEPTOMAIL_NOTIFY_API_KEY: 'test-notify', BREVO_API_KEY: 'test-brevo' };

const valid = (over = {}) => ({
  program: 'usa-real-estate-enterprise',
  name: 'Jane Doe',
  email: 'jane@example.com',
  job_title: 'Sales Manager',
  country: 'United States',
  team_size: '26–50',
  website: '',
  turnstile_token: 'ok',
  ...over,
});

async function post(body, { url = PROD, env = ENV } = {}) {
  const res = await onRequestPost(ctx({ url, body, env }));
  return { status: res.status, data: await res.json() };
}

let fx;
test.beforeEach(() => { fx = mockFetch(); });
test.afterEach(() => fx.restore());

const brevoCalls = () => fx.calls.filter((c) => c.url.includes('api.brevo.com'));
const zeptoCalls = () => fx.calls.filter((c) => c.url.startsWith('https://cpaas.zoho.com/v1.1/email'));

test('valid request: Turnstile checked, one ZeptoMail email from notifications@ to steven@medjay.pro with Reply-To and program name', async () => {
  const r = await post(valid());
  assert.equal(r.status, 200);
  assert.equal(r.data.message, 'Thanks, we have your details.');
  assert.equal(fx.calls.filter((c) => c.url.includes('turnstile')).length, 1);
  const z = zeptoCalls();
  assert.equal(z.length, 1);
  assert.equal(z[0].init.headers.Authorization, 'Zoho-enczapikey test-notify');
  const sent = JSON.parse(z[0].init.body);
  assert.deepEqual(sent.from, { address: 'notifications@medjayjobs.com', name: 'MEDJAY Website' });
  assert.deepEqual(sent.to, [{ email_address: { address: 'steven@medjay.pro' } }]);
  assert.deepEqual(sent.reply_to, [{ address: 'jane@example.com', name: 'Jane Doe' }]);
  assert.equal(sent.subject, 'Program request: MEDJAY Enterprise Brokerage Program: USA Edition (Jane Doe)');
  for (const v of ['Jane Doe', 'jane@example.com', 'Sales Manager', 'United States', '26–50']) assert.ok(sent.htmlbody.includes(v), v);
  assert.equal(brevoCalls().length, 0, 'never Brevo');
});

test('every program accepts exactly its own team-size options (checked server-side)', async () => {
  for (const [slug, p] of Object.entries(PROGRAMS)) {
    for (const t of p.teamSizes) {
      const extra = slug === 'workshops' ? { topic: 'first-contact', format: 'online', language: 'English', company: 'Acme' } : {};
      const r = await post(valid({ program: slug, team_size: t, ...extra }), { url: PREVIEW });
      assert.equal(r.status, 200, `${slug}: ${t}`);
    }
  }
  assert.equal((await post(valid({ program: 'usa-real-estate-enterprise', team_size: 'Just me' }))).status, 400);
  assert.equal((await post(valid({ program: 'usa-real-estate', team_size: 'Up to 25' }))).status, 400);
  assert.equal((await post(valid({ program: 'selling-to-contractors', team_size: 'Over 100' }))).status, 400);
  assert.equal(zeptoCalls().length, 0);
});

test('team-size lists per program', () => {
  assert.deepEqual(PROGRAMS['usa-real-estate-enterprise'].teamSizes, ['Up to 25', '26–50', '51–100', 'Over 100']);
  const hub = ['Just me', '2–10', '11–50', '50–100', '100–200', '200+'];
  assert.deepEqual(PROGRAMS['usa-real-estate'].teamSizes, hub);
  assert.deepEqual(PROGRAMS['selling-to-contractors'].teamSizes, hub);
  assert.deepEqual(Object.keys(PROGRAMS).sort(), ['egypt-real-estate', 'egypt-real-estate-enterprise', 'selling-to-contractors', 'usa-real-estate', 'usa-real-estate-enterprise', 'workshops']);
});

test('missing fields, bad email, unknown program, over-long values and bad JSON are rejected; nothing sent', async () => {
  for (const k of ['name', 'email', 'job_title', 'country', 'team_size']) {
    const r = await post(valid({ [k]: '' }));
    assert.equal(r.status, 400, k);
  }
  assert.equal((await post(valid({ email: 'not-an-email' }))).status, 400);
  assert.equal((await post(valid({ program: 'usa-real-estate-x' }))).status, 400);
  assert.equal((await post(valid({ program: '__proto__' }))).status, 400);
  assert.equal((await post(valid({ name: 'x'.repeat(101) }))).status, 400);
  assert.equal((await post(valid({ country: 'x'.repeat(101) }))).status, 400);
  assert.equal((await post('{not json')).status, 400);
  assert.equal(fx.calls.length, 0);
});

test('honeypot filled: success message, nothing verified or sent', async () => {
  const r = await post(valid({ website: 'http://spam.example' }));
  assert.equal(r.status, 200);
  assert.equal(r.data.message, 'Thanks, we have your details.');
  assert.equal(fx.calls.length, 0);
});

test('Turnstile: missing token 400, failed check 403, missing secret 500 with the fallback message; nothing sent', async () => {
  assert.equal((await post(valid({ turnstile_token: '' }))).status, 400);
  assert.equal((await post(valid({ turnstile_token: 'bad' }))).status, 403);
  const noSecret = await post(valid(), { env: { ZEPTOMAIL_NOTIFY_API_KEY: 'k' } });
  assert.equal(noSecret.status, 500);
  assert.equal(noSecret.data.message, 'Something went wrong. Please try again later, or email steven@medjay.pro.');
  assert.equal(zeptoCalls().length, 0);
});

test('missing ZEPTOMAIL_NOTIFY_API_KEY 500 with the fallback message (even with BREVO_API_KEY set); nothing sent', async () => {
  const noKey = await post(valid(), { env: { TURNSTILE_SECRET_KEY: 's', BREVO_API_KEY: 'test-brevo' } });
  assert.equal(noKey.status, 500);
  assert.equal(noKey.data.message, 'Something went wrong. Please try again later, or email steven@medjay.pro.');
  assert.equal(zeptoCalls().length, 0);
  assert.equal(brevoCalls().length, 0);
});

test('ZeptoMail non-2xx: 500 (never 502) with the approved error message', async () => {
  fx.restore();
  fx = mockFetch({ zeptoStatus: 500 });
  const r = await post(valid());
  assert.equal(r.status, 500);
  assert.equal(r.data.message, 'Something went wrong. Please try again.');
  assert.equal(zeptoCalls().length, 1);
});

test('ZeptoMail network failure: 500 (never 502) with the approved error message', async () => {
  fx.restore();
  const orig = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('turnstile')) return new Response(JSON.stringify({ success: true }), { status: 200 });
    throw new Error('down');
  };
  try {
    const r = await post(valid());
    assert.equal(r.status, 500);
    assert.equal(r.data.message, 'Something went wrong. Please try again.');
  } finally {
    globalThis.fetch = orig;
    fx = mockFetch();
  }
});

test('a token pasted with the "Zoho-enczapikey" prefix sends the clean header', async () => {
  await post(valid(), { env: { ...ENV, ZEPTOMAIL_NOTIFY_API_KEY: '  Zoho-enczapikey test-notify\n' } });
  assert.equal(zeptoCalls()[0].init.headers.Authorization, 'Zoho-enczapikey test-notify');
});

test('preview host: validated, success returned, nothing verified or sent, no personal data logged', async () => {
  const logs = [];
  const orig = console.log;
  console.log = (...a) => logs.push(a.join(' '));
  try {
    const r = await post(valid(), { url: PREVIEW });
    assert.equal(r.status, 200);
  } finally {
    console.log = orig;
  }
  assert.equal(fx.calls.length, 0);
  const all = logs.join('\n');
  for (const v of ['Jane Doe', 'jane@example.com', 'Sales Manager', 'United States']) assert.ok(!all.includes(v), `logged ${v}`);
});

test('HTML is escaped in the email and the subject is a single line', async () => {
  await post(valid({ name: 'Eve <b>\r\nBcc: x@y.z', job_title: '<script>alert(1)</script>' }));
  const sent = JSON.parse(zeptoCalls()[0].init.body);
  assert.ok(!sent.htmlbody.includes('<script>'));
  assert.ok(sent.htmlbody.includes('&lt;script&gt;'));
  assert.ok(!/[\r\n]/.test(sent.subject));
  assert.ok(!/[\r\n]/.test(sent.reply_to[0].name));
});

test('no response from this endpoint says "Server not configured"', () => {
  const src = readFileSync(new URL('../functions/api/program-interest.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('Server not configured'));
});

test('program-interest carries no Brevo code and reads ZEPTOMAIL_NOTIFY_API_KEY', () => {
  const src = readFileSync(new URL('../functions/api/program-interest.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('api.brevo.com'));
  assert.ok(!src.includes('BREVO_API_KEY'));
  assert.ok(src.includes('ZEPTOMAIL_NOTIFY_API_KEY'));
});

test('workshops: 5-30 team sizes only, extra fields required and validated, included in email', async () => {
  assert.deepEqual(PROGRAMS['workshops'].teamSizes, ['5–10', '11–20', '21–30']);
  const w = (over = {}) => valid({ program: 'workshops', team_size: '5–10', topic: 'objection-handling-art', format: 'on-site', language: 'Arabic', company: 'Acme LLC', preferred_date: '2027-01-15', message: 'Two topics please', ...over });
  const r = await post(w());
  assert.equal(r.status, 200);
  const sent = JSON.parse(zeptoCalls()[0].init.body);
  for (const v of ['objection-handling-art', 'on-site', 'Arabic', 'Acme LLC', '2027-01-15', 'Two topics please', '5–10']) assert.ok(sent.htmlbody.includes(v), v);
  for (const k of ['topic', 'format', 'language', 'company']) assert.equal((await post(w({ [k]: '' }))).status, 400, k);
  assert.equal((await post(w({ topic: 'nope' }))).status, 400);
  assert.equal((await post(w({ format: 'phone' }))).status, 400);
  assert.equal((await post(w({ language: 'French' }))).status, 400);
  assert.equal((await post(w({ team_size: 'Just me' }))).status, 400);
  assert.equal((await post(w({ preferred_date: '15/01/2027' }))).status, 400);
});
