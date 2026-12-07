// Phase 4 email migration: the shared ZeptoMail helper, POST
// /api/course-lead and POST /api/customize-request. (program-interest
// and exam claim are covered in their own test files.) No live
// ZeptoMail or Zoho calls: fetch is mocked, and every token is fake —
// the real ZEPTOMAIL_NOTIFY_API_KEY is never needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeD1 } from './d1-shim.js';
import { ctx, mockFetch, seedZohoCampaigns } from './helpers.js';
import { sendZeptoMail, sendZeptoMailDetailed, normalizeZeptoToken } from '../functions/_lib/zeptomail.js';
import { _resetZohoTokenCache } from '../functions/_lib/zoho-campaigns.js';
import { onRequestPost as courseLead } from '../functions/api/course-lead.js';
import { onRequestPost as customize } from '../functions/api/customize-request.js';

let fx;
test.beforeEach(() => { _resetZohoTokenCache(); fx = mockFetch(); });
test.afterEach(() => fx.restore());

const zeptoCalls = () => fx.calls.filter((c) => c.url.startsWith('https://cpaas.zoho.com/v1.1/email'));
const subscribeCalls = () => fx.calls.filter((c) => c.url.startsWith('https://campaigns.zoho.com/api/v1.1/json/listsubscribe'));
const brevoCalls = () => fx.calls.filter((c) => c.url.includes('api.brevo.com'));

function withFailingFetch(fn) {
  return async () => {
    fx.restore();
    const orig = globalThis.fetch;
    globalThis.fetch = async () => { throw new Error('down'); };
    try {
      await fn();
    } finally {
      globalThis.fetch = orig;
      fx = mockFetch();
    }
  };
}

// ---------- shared helper ----------

test('sendZeptoMail: posts the Zoho request shape to cpaas.zoho.com and returns true on 201', async () => {
  const ok = await sendZeptoMail('test-notify', {
    from: { address: 'notifications@medjayjobs.com', name: 'MEDJAY' },
    to: { address: 'a@example.com', name: 'A' },
    replyTo: 'r@example.com',
    subject: 'Hi',
    html: '<p>Hi</p>',
    text: 'Hi',
  });
  assert.equal(ok, true);
  const [call] = zeptoCalls();
  assert.equal(call.url, 'https://cpaas.zoho.com/v1.1/email');
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.headers.Authorization, 'Zoho-enczapikey test-notify');
  assert.deepEqual(JSON.parse(call.init.body), {
    from: { address: 'notifications@medjayjobs.com', name: 'MEDJAY' },
    to: [{ email_address: { address: 'a@example.com', name: 'A' } }],
    subject: 'Hi',
    reply_to: [{ address: 'r@example.com' }],
    htmlbody: '<p>Hi</p>',
    textbody: 'Hi',
  });
});

test('sendZeptoMail: no reply_to / textbody keys when not given', async () => {
  await sendZeptoMail('k', { from: 'f@example.com', to: 't@example.com', subject: 's', html: 'h' });
  const body = JSON.parse(zeptoCalls()[0].init.body);
  assert.ok(!('reply_to' in body));
  assert.ok(!('textbody' in body));
  assert.deepEqual(body.from, { address: 'f@example.com' });
});

test('sendZeptoMail: false (never throws) on missing token, non-2xx and network failure', async () => {
  assert.equal(await sendZeptoMail('', { to: 'a@example.com' }), false);
  assert.equal(await sendZeptoMail(undefined, { to: 'a@example.com' }), false);
  assert.equal(zeptoCalls().length, 0, 'missing token: no API call');
  fx.restore();
  fx = mockFetch({ zeptoStatus: 401 });
  assert.equal(await sendZeptoMail('k', { from: 'f@example.com', to: 'a@example.com', subject: 's', html: 'h' }), false);
  const d = await sendZeptoMailDetailed('k', { from: 'f@example.com', to: 'a@example.com', subject: 's', html: 'h' });
  assert.equal(d.ok, false);
  assert.equal(d.status, 401);
  assert.match(d.detail, /zepto error/);
  fx.restore();
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('down'); };
  try {
    assert.equal(await sendZeptoMail('k', { from: 'f@example.com', to: 'a@example.com', subject: 's', html: 'h' }), false);
    assert.equal(await sendZeptoMail('k', null), false);
  } finally {
    globalThis.fetch = orig;
    fx = mockFetch();
  }
});

test('normalizeZeptoToken: trim + strip one literal "Zoho-enczapikey " prefix; cv-rater re-exports the same function', async () => {
  for (const k of ['test-zepto', 'Zoho-enczapikey test-zepto', 'zoho-ENCZAPIKEY   test-zepto', '  test-zepto\n', '\n\tZoho-enczapikey test-zepto \r\n']) {
    assert.equal(normalizeZeptoToken(k), 'test-zepto', JSON.stringify(k));
  }
  const cv = await import('../functions/_lib/cv-rater.js');
  assert.equal(cv.normalizeZeptoToken, normalizeZeptoToken);
});

// ---------- POST /api/course-lead ----------

const LEAD_URL = 'https://medjay.pro/api/course-lead';
const LEAD_PREVIEW = 'https://abc123.medjay.pages.dev/api/course-lead';

function leadSetup() {
  const DB = makeD1();
  DB.raw.exec(readFileSync(new URL('../migrations/0002_course_tracking.sql', import.meta.url), 'utf8'));
  // BREVO_API_KEY stays in the env on purpose: the endpoint must ignore it.
  const env = { DB, ZEPTOMAIL_NOTIFY_API_KEY: 'test-notify', BREVO_API_KEY: 'test-brevo', ...seedZohoCampaigns(DB) };
  return { DB, env };
}

const lead = (over = {}) => ({ course: 'retail-sales-essentials', email: 'Jane@Example.com', role: 'Manager', team_size: '2-10', website: '', ...over });

async function postLead(env, body, url = LEAD_URL) {
  const c = ctx({ url, body, env });
  const res = await courseLead(c);
  await Promise.all(c.waits);
  return { status: res.status, data: await res.json(), waits: c.waits.length };
}

const leadRow = (DB) => DB.raw.prepare('SELECT * FROM course_leads ORDER BY id DESC LIMIT 1').get();

test('course-lead: follow-up lead (Manager, 2-10) — Campaigns courses add (email only) + ZeptoMail alert; status recorded', async () => {
  const { DB, env } = leadSetup();
  const r = await postLead(env, lead());
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { ok: true, message: 'Thanks. You are on the list.' });

  const sub = subscribeCalls();
  assert.equal(sub.length, 1);
  const q = new URL(sub[0].url).searchParams;
  assert.equal(q.get('listkey'), 'courses-listkey');
  assert.equal(q.get('email'), 'jane@example.com');
  assert.deepEqual(JSON.parse(q.get('contactinfo')), { 'Contact Email': 'jane@example.com' }, 'no ROLE / TEAM_SIZE / COURSE fields');
  for (const k of ['ROLE', 'TEAM_SIZE', 'COURSE']) assert.ok(!sub[0].url.includes(k), k);

  const mail = zeptoCalls();
  assert.equal(mail.length, 1);
  assert.equal(mail[0].init.headers.Authorization, 'Zoho-enczapikey test-notify');
  const sent = JSON.parse(mail[0].init.body);
  assert.deepEqual(sent.from, { address: 'notifications@medjayjobs.com', name: 'MEDJAY Website' });
  assert.deepEqual(sent.to, [{ email_address: { address: 'steven@medjay.pro' } }]);
  assert.deepEqual(sent.reply_to, [{ address: 'jane@example.com' }]);
  assert.equal(sent.subject, 'Follow-up lead: Manager, team 2-10 (Retail Sales Essentials)');
  for (const v of ['jane@example.com', 'Manager', '2-10', 'Retail Sales Essentials', 'Follow up']) assert.ok(sent.htmlbody.includes(v), v);

  const row = leadRow(DB);
  assert.equal(row.follow_up, 1);
  assert.equal(row.brevo_status, 'campaigns: ok; zepto: ok');
  assert.equal(brevoCalls().length, 0, 'never Brevo');
});

test('course-lead: Business Owner with 50+ also triggers the alert', async () => {
  const { DB, env } = leadSetup();
  await postLead(env, lead({ role: 'Business Owner', team_size: '50+' }));
  assert.equal(zeptoCalls().length, 1);
  assert.equal(leadRow(DB).brevo_status, 'campaigns: ok; zepto: ok');
});

test('course-lead: no alert outside the rule (team of 1, Individual, Team Leader) — Campaigns add only', async () => {
  for (const [role, team_size] of [['Manager', '1'], ['Business Owner', '1'], ['Individual', '50+'], ['Team Leader', '11-50']]) {
    fx.restore();
    fx = mockFetch();
    _resetZohoTokenCache();
    const { DB, env } = leadSetup();
    const r = await postLead(env, lead({ role, team_size }));
    assert.equal(r.status, 200, `${role}/${team_size}`);
    assert.equal(zeptoCalls().length, 0, `${role}/${team_size}: no alert`);
    assert.equal(subscribeCalls().length, 1, `${role}/${team_size}: list add`);
    const row = leadRow(DB);
    assert.equal(row.follow_up, 0);
    assert.equal(row.brevo_status, 'campaigns: ok');
  }
});

test('course-lead: ZeptoMail / Campaigns HTTP failures never fail the request; error text recorded', async () => {
  fx.restore();
  fx = mockFetch({ zeptoStatus: 500, campaignsStatus: 500 });
  const { DB, env } = leadSetup();
  const r = await postLead(env, lead());
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
  assert.equal(leadRow(DB).brevo_status, 'campaigns: error; zepto: error');
});

test('course-lead: network failure never fails the request', withFailingFetch(async () => {
  const { DB, env } = leadSetup();
  const r = await postLead(env, lead());
  assert.equal(r.status, 200);
  assert.equal(leadRow(DB).brevo_status, 'campaigns: error; zepto: error');
}));

test('course-lead: missing ZEPTOMAIL_NOTIFY_API_KEY — no send, "zepto: no key" recorded, request still succeeds', async () => {
  const { DB, env } = leadSetup();
  delete env.ZEPTOMAIL_NOTIFY_API_KEY;
  const r = await postLead(env, lead());
  assert.equal(r.status, 200);
  assert.equal(zeptoCalls().length, 0);
  assert.equal(brevoCalls().length, 0, 'no Brevo fallback');
  assert.equal(leadRow(DB).brevo_status, 'campaigns: ok; zepto: no key');
});

test('course-lead: Campaigns not connected (no oauth row) — "campaigns: error", alert still sent', async () => {
  const DB = makeD1();
  DB.raw.exec(readFileSync(new URL('../migrations/0002_course_tracking.sql', import.meta.url), 'utf8'));
  const env = { DB, ZEPTOMAIL_NOTIFY_API_KEY: 'test-notify', ZOHO_CLIENT_ID: 'x', ZOHO_CLIENT_SECRET: 'y' };
  const r = await postLead(env, lead());
  assert.equal(r.status, 200);
  assert.equal(subscribeCalls().length, 0);
  assert.equal(zeptoCalls().length, 1);
  assert.equal(leadRow(DB).brevo_status, 'campaigns: error; zepto: ok');
});

test('course-lead: preview host and honeypot — nothing saved or sent', async () => {
  const { DB, env } = leadSetup();
  const origLog = console.log;
  console.log = () => {};
  try {
    assert.equal((await postLead(env, lead(), LEAD_PREVIEW)).status, 200);
  } finally {
    console.log = origLog;
  }
  assert.equal((await postLead(env, lead({ website: 'http://spam.example' }))).status, 200);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) n FROM course_leads').get().n, 0);
  assert.equal(fx.calls.length, 0);
});

test('course-lead: invalid input rejected, nothing sent', async () => {
  const { DB, env } = leadSetup();
  assert.equal((await postLead(env, lead({ email: 'nope' }))).status, 400);
  assert.equal((await postLead(env, lead({ role: 'CEO' }))).status, 400);
  assert.equal((await postLead(env, lead({ team_size: '3' }))).status, 400);
  assert.equal((await postLead(env, lead({ course: 'nope' }))).status, 400);
  assert.equal(DB.raw.prepare('SELECT COUNT(*) n FROM course_leads').get().n, 0);
  assert.equal(fx.calls.length, 0);
});

test('course-lead: HTML in the alert is escaped', async () => {
  const { env } = leadSetup();
  // Email allowlist blocks most markup; check the escape path with a quote/ampersand address.
  await postLead(env, lead({ email: "o'neil&co@example.com" }));
  const sent = JSON.parse(zeptoCalls()[0].init.body);
  assert.ok(sent.htmlbody.includes('o&#39;neil&amp;co@example.com'));
});

// ---------- POST /api/customize-request ----------

const CUST_URL = 'https://medjay.pro/api/customize-request';
const CUST_ENV = { ZEPTOMAIL_NOTIFY_API_KEY: 'test-notify', BREVO_API_KEY: 'test-brevo' };
const cust = (over = {}) => ({ name: 'Jane Doe', email: 'jane@example.com', industry: 'Retail', industryDetail: 'Fashion', teamSize: '11-50', need: 'Line 1\nLine 2', ...over });

async function postCust(body, { env = CUST_ENV, url = CUST_URL } = {}) {
  const res = await customize(ctx({ url, body, env }));
  return { status: res.status, data: await res.json() };
}

test('customize-request: one ZeptoMail email from notifications@ to steven@medjay.pro, submitter as Reply-To, same subject/body', async () => {
  const r = await postCust(cust());
  assert.equal(r.status, 200);
  assert.equal(r.data.message, "Thanks — we'll be in touch shortly.");
  const mail = zeptoCalls();
  assert.equal(mail.length, 1);
  assert.equal(mail[0].init.headers.Authorization, 'Zoho-enczapikey test-notify');
  const sent = JSON.parse(mail[0].init.body);
  assert.deepEqual(sent.from, { address: 'notifications@medjayjobs.com', name: 'MEDJAY Website' });
  assert.deepEqual(sent.to, [{ email_address: { address: 'steven@medjay.pro' } }]);
  assert.deepEqual(sent.reply_to, [{ address: 'jane@example.com', name: 'Jane Doe' }]);
  assert.equal(sent.subject, 'Customize Request: Jane Doe (Retail)');
  for (const v of ['<strong>Name:</strong> Jane Doe', '<strong>Industry Detail:</strong> Fashion', '<strong>Team Size:</strong> 11-50', 'Line 1<br>Line 2']) {
    assert.ok(sent.htmlbody.includes(v), v);
  }
  assert.equal(brevoCalls().length, 0, 'never Brevo');
});

test('customize-request: missing ZEPTOMAIL_NOTIFY_API_KEY → 500, nothing sent (BREVO_API_KEY ignored)', async () => {
  const r = await postCust(cust(), { env: { BREVO_API_KEY: 'test-brevo' } });
  assert.equal(r.status, 500);
  assert.equal(r.data.message, 'Server not configured. Please try again later.');
  assert.equal(fx.calls.length, 0);
});

test('customize-request: ZeptoMail non-2xx → 500 (never 502)', async () => {
  fx.restore();
  fx = mockFetch({ zeptoStatus: 500 });
  const r = await postCust(cust());
  assert.equal(r.status, 500);
  assert.equal(r.data.message, 'Something went wrong. Please try again.');
});

test('customize-request: network failure → 500', withFailingFetch(async () => {
  const r = await postCust(cust());
  assert.equal(r.status, 500);
  assert.equal(r.data.message, 'Something went wrong. Please try again.');
}));

test('customize-request: validation and preview host unchanged — nothing sent', async () => {
  assert.equal((await postCust(cust({ need: '' }))).status, 400);
  assert.equal((await postCust(cust({ email: 'nope' }))).status, 400);
  assert.equal((await postCust('{bad')).status, 400);
  const origLog = console.log;
  console.log = () => {};
  try {
    assert.equal((await postCust(cust(), { url: 'https://abc123.medjay.pages.dev/api/customize-request' })).status, 200);
  } finally {
    console.log = origLog;
  }
  assert.equal(fx.calls.length, 0);
});

test('customize-request: HTML escaped in the body', async () => {
  await postCust(cust({ need: '<script>x</script>' }));
  const sent = JSON.parse(zeptoCalls()[0].init.body);
  assert.ok(!sent.htmlbody.includes('<script>'));
  assert.ok(sent.htmlbody.includes('&lt;script&gt;'));
});

// ---------- source checks ----------

test('the four migrated endpoints carry no Brevo calls and read ZEPTOMAIL_NOTIFY_API_KEY; no 502 from the send paths', () => {
  for (const f of ['course-lead.js', 'customize-request.js', 'program-interest.js', 'exam/claim.js']) {
    const src = readFileSync(new URL(`../functions/api/${f}`, import.meta.url), 'utf8');
    assert.ok(!src.includes('api.brevo.com'), f);
    assert.ok(!src.includes('BREVO_API_KEY'), f);
    assert.ok(src.includes('ZEPTOMAIL_NOTIFY_API_KEY'), f);
    assert.ok(src.includes('notifications@medjayjobs.com'), f);
  }
  const cr = readFileSync(new URL('../functions/api/customize-request.js', import.meta.url), 'utf8');
  assert.ok(!/,\s*50[23]\)/.test(cr), 'customize-request never answers 502/503');
});
