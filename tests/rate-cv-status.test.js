// Tests for GET /api/rate-cv-status and the shared limits helper
// (functions/_lib/rate-cv-limits.js). Run from the repo root:
//   node --import ./tests/json-hook.js --test tests/rate-cv-status.test.js
// Fake data only.

import test from 'node:test';
import assert from 'node:assert/strict';

import { makeD1 } from './d1-shim.js';
import { onRequestGet as status } from '../functions/api/rate-cv-status.js';
import { getRateCvCounts, dubaiDayStart, siteDailyCap, PER_EMAIL_LIMIT, DEFAULT_SITE_DAILY_CAP } from '../functions/_lib/rate-cv-limits.js';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const KEYS = ['ok', 'siteCap', 'siteUsed', 'siteRemaining', 'emailUsed', 'emailRemaining'];

function get(env, email) {
  const url = 'https://medjay.pro/api/rate-cv-status' + (email === undefined ? '' : '?email=' + encodeURIComponent(email));
  return status({ request: new Request(url), env, params: {} });
}

function seed(DB, email, atMs, score = 7) {
  DB.raw.prepare('INSERT INTO cv_ratings (email, score, created_at) VALUES (?, ?, ?)')
    .run(email, score, new Date(atMs).toISOString());
}

test('status: no email -> site counts, email fields null, no-store, counts only', async () => {
  const DB = makeD1();
  const now = Date.now();
  seed(DB, 'a@example.com', now - 1 * MIN, 9);
  seed(DB, 'b@example.com', now - 2 * MIN, 3);
  const res = await get({ DB });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.match(res.headers.get('Content-Type'), /application\/json/);
  const body = await res.json();
  assert.deepEqual(Object.keys(body).sort(), [...KEYS].sort(), 'counts only — no scores, dates or emails');
  // Rows seeded 1–2 min ago belong to today's Dubai day unless the test
  // straddles Dubai midnight (20:00 UTC); compute the expectation with
  // the fixed UTC+4 offset, independently of the helper.
  const dayStart = Math.floor((now + 4 * HOUR) / (24 * HOUR)) * (24 * HOUR) - 4 * HOUR;
  const expected = [now - 1 * MIN, now - 2 * MIN].filter((t) => t >= dayStart).length;
  assert.equal(body.ok, true);
  assert.equal(body.siteCap, 100);
  assert.equal(body.siteUsed, expected);
  assert.equal(body.siteRemaining, 100 - expected);
  assert.equal(body.emailUsed, null);
  assert.equal(body.emailRemaining, null);
  const text = JSON.stringify(body);
  assert.ok(!/example\.com|score|created_at|T\d\d:/.test(text), 'no email, score or date leaks');
  // No email -> the email query never runs.
  assert.equal(DB.calls.filter((sql) => /email = \?/.test(sql)).length, 0);
});

test('status: cap comes from RATE_CV_SITE_CAP; junk falls back to 100; remaining never negative', async () => {
  const DB = makeD1();
  const now = Date.now();
  for (let i = 0; i < 5; i++) seed(DB, `u${i}@example.com`, now);

  let body = await (await get({ DB, RATE_CV_SITE_CAP: '250' })).json();
  assert.equal(body.siteCap, 250);
  assert.equal(body.siteRemaining, 250 - body.siteUsed);

  body = await (await get({ DB, RATE_CV_SITE_CAP: '3' })).json();
  assert.equal(body.siteCap, 3);
  assert.equal(body.siteUsed, 5);
  assert.equal(body.siteRemaining, 0, 'over the cap shows 0, not a negative number');

  for (const junk of ['lots', '0', '-5', '', undefined]) {
    body = await (await get({ DB, RATE_CV_SITE_CAP: junk })).json();
    assert.equal(body.siteCap, DEFAULT_SITE_DAILY_CAP, `RATE_CV_SITE_CAP=${junk}`);
  }
  assert.equal(siteDailyCap({ RATE_CV_SITE_CAP: '42' }), 42);
});

test('status: invalid or empty email -> 200 with null email fields, never an error', async () => {
  const DB = makeD1();
  seed(DB, 'jane@example.com', Date.now() - MIN);
  for (const bad of ['', 'nope', 'jane@', '@example.com', 'jane @example.com', 'a'.repeat(250) + '@x.com']) {
    DB.calls.length = 0;
    const res = await get({ DB }, bad);
    assert.equal(res.status, 200, `email=${bad}`);
    const body = await res.json();
    assert.equal(body.emailUsed, null);
    assert.equal(body.emailRemaining, null);
    assert.equal(typeof body.siteRemaining, 'number');
    assert.equal(DB.calls.filter((sql) => /email = \?/.test(sql)).length, 0, 'invalid email never queried');
  }
});

test('status: valid email counts the ROLLING 24 hours, normalised like the endpoint', async () => {
  const DB = makeD1();
  const now = Date.now();
  seed(DB, 'jane@example.com', now - 1 * MIN);
  seed(DB, 'jane@example.com', now - 23 * HOUR);
  seed(DB, 'jane@example.com', now - 25 * HOUR); // outside the window
  seed(DB, 'other@example.com', now - 1 * MIN);  // someone else
  const body = await (await get({ DB }, '  Jane@Example.COM ')).json();
  assert.equal(body.emailUsed, 2);
  assert.equal(body.emailRemaining, 0, 'clamped at 0 once the single rating is used');

  seed(DB, 'jane@example.com', now - 2 * MIN);
  seed(DB, 'jane@example.com', now - 3 * MIN);
  const full = await (await get({ DB }, 'jane@example.com')).json();
  assert.equal(full.emailUsed, 4);
  assert.equal(full.emailRemaining, 0, 'never negative');
});

test('helper: dubaiDayStart is 20:00 UTC the previous UTC day (00:00 Dubai)', () => {
  assert.equal(dubaiDayStart(Date.parse('2026-12-07T19:59:59.999Z')), '2026-12-06T20:00:00.000Z', '23:59:59.999 Dubai on 7 Dec');
  assert.equal(dubaiDayStart(Date.parse('2026-12-07T20:00:00.000Z')), '2026-12-07T20:00:00.000Z', 'exactly 00:00 Dubai on 8 Dec');
  assert.equal(dubaiDayStart(Date.parse('2026-12-08T00:30:00.000Z')), '2026-12-07T20:00:00.000Z', '04:30 Dubai on 8 Dec (the old UTC reset no longer matters)');
  assert.equal(dubaiDayStart(Date.parse('2026-12-08T03:59:59.999Z')), '2026-12-07T20:00:00.000Z');
  assert.equal(dubaiDayStart(Date.parse('2026-12-31T21:00:00.000Z')), '2026-12-31T20:00:00.000Z', 'year rollover: 01:00 Dubai on 1 Jan');
  assert.equal(dubaiDayStart(Date.parse('2027-03-01T19:00:00.000Z')), '2027-02-28T20:00:00.000Z', 'month rollover');
});

test('helper: site count uses the Dubai calendar day (resets 20:00 UTC); email count is rolling across midnight', async () => {
  const DB = makeD1();
  const env = { DB };
  const now = Date.parse('2026-12-07T20:30:00.000Z'); // 00:30 Dubai, 8 Dec
  seed(DB, 'jane@example.com', Date.parse('2026-12-07T19:59:00.000Z')); // 23:59 Dubai, 7 Dec -> old Dubai day
  seed(DB, 'jane@example.com', Date.parse('2026-12-07T19:59:59.999Z')); // one ms before Dubai midnight -> old day
  seed(DB, 'jane@example.com', Date.parse('2026-12-07T20:00:00.000Z')); // exactly Dubai midnight -> new day
  seed(DB, 'bob@example.com', Date.parse('2026-12-07T20:10:00.000Z'));  // new day
  const c = await getRateCvCounts(env, 'jane@example.com', now);
  assert.equal(c.siteUsed, 2, '20:00 UTC counts toward the new Dubai day; 19:59 UTC does not');
  assert.equal(c.siteRemaining, 98);
  assert.equal(c.emailUsed, 3, 'the pre-midnight ratings still count in the rolling 24h window');
  assert.equal(c.emailRemaining, 0);

  // Just before Dubai midnight the day started 6 Dec 20:00Z, so every
  // row counts (the query is created_at >= day start, nothing more).
  const before = await getRateCvCounts(env, null, Date.parse('2026-12-07T19:59:59.999Z'));
  assert.equal(before.siteUsed, 4, 'rows at/after the day start count (future rows included, as in the guard query)');
  assert.equal(before.emailUsed, null);

  // UTC midnight (04:00 Dubai) is no longer a boundary: at 00:30 UTC on
  // 8 Dec the same Dubai day is still running, so nothing resets.
  const afterUtcMidnight = await getRateCvCounts(env, null, Date.parse('2026-12-08T00:30:00.000Z'));
  assert.equal(afterUtcMidnight.siteUsed, 2, 'no reset at UTC midnight / 04:00 Dubai');
});

test('status: missing D1 binding or a failing query -> JSON 500, never 502', async () => {
  let res = await get({});
  assert.equal(res.status, 500);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal((await res.json()).ok, false);

  const unmigrated = makeD1({ migrate: false }); // no cv_ratings table
  res = await get({ DB: unmigrated }, 'jane@example.com');
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.match(body.message, /try again later/);
});
