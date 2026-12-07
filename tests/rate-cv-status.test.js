// Tests for GET /api/rate-cv-status and the shared limits helper
// (functions/_lib/rate-cv-limits.js). Run from the repo root:
//   node --import ./tests/json-hook.js --test tests/rate-cv-status.test.js
// Fake data only.

import test from 'node:test';
import assert from 'node:assert/strict';

import { makeD1 } from './d1-shim.js';
import { onRequestGet as status } from '../functions/api/rate-cv-status.js';
import { getRateCvCounts, siteDailyCap, PER_EMAIL_LIMIT, DEFAULT_SITE_DAILY_CAP } from '../functions/_lib/rate-cv-limits.js';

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
  // Rows seeded 1–2 min ago belong to today's UTC day unless the test
  // straddles UTC midnight; compute the expectation the same way.
  const dayStart = new Date(new Date(now).toISOString().slice(0, 10) + 'T00:00:00.000Z').getTime();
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
  assert.equal(body.emailRemaining, PER_EMAIL_LIMIT - 2);

  seed(DB, 'jane@example.com', now - 2 * MIN);
  seed(DB, 'jane@example.com', now - 3 * MIN);
  const full = await (await get({ DB }, 'jane@example.com')).json();
  assert.equal(full.emailUsed, 4);
  assert.equal(full.emailRemaining, 0, 'never negative');
});

test('helper: site count uses the UTC calendar day; email count is rolling across midnight', async () => {
  const DB = makeD1();
  const env = { DB };
  const now = Date.parse('2026-12-08T00:30:00.000Z'); // 04:30 Dubai
  seed(DB, 'jane@example.com', Date.parse('2026-12-07T23:59:59.999Z')); // yesterday (UTC)
  seed(DB, 'jane@example.com', Date.parse('2026-12-08T00:00:00.000Z')); // exactly UTC midnight
  seed(DB, 'bob@example.com', Date.parse('2026-12-08T00:10:00.000Z'));
  const c = await getRateCvCounts(env, 'jane@example.com', now);
  assert.equal(c.siteUsed, 2, 'midnight counts, one ms before does not');
  assert.equal(c.siteRemaining, 98);
  assert.equal(c.emailUsed, 2, 'the 23:59 rating still counts in the rolling window');
  assert.equal(c.emailRemaining, 1);

  // At 23:59:59.999Z the day start is 7 Dec 00:00Z, so the 23:59 row
  // counts too (the query is created_at >= day start, nothing more).
  const before = await getRateCvCounts(env, null, Date.parse('2026-12-07T23:59:59.999Z'));
  assert.equal(before.siteUsed, 3, 'rows at/after the day start count (future rows included, as in the guard query)');
  assert.equal(before.emailUsed, null);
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
