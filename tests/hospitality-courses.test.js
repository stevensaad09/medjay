// Hospitality Courses (23 Dec 2026): hub + 6 course pages + 30 day pages.
// Workshops and Hospitality Courses are separate products: no workshop
// selling on hospitality pages. Free Level 1 approved by Steven 23 Dec
// 2026 with free video lessons (uploaded Private, publish on Steven's
// approval); still no price/exam/certificate claims.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const COURSES = [
  ['hotel-front-office-essentials', 'Hotel Front Office Essentials'],
  ['hotel-reservations-essentials', 'Hotel Reservations Essentials'],
  ['guest-service-service-recovery-essentials', 'Guest Service &amp; Service Recovery Essentials'],
  ['hotel-sales-essentials', 'Hotel Sales Essentials'],
  ['hotel-fb-upselling-essentials', 'Hotel F&amp;B Upselling Essentials'],
  ['hotel-team-leader-essentials', 'Hotel Team Leader Essentials'],
];

function rendered(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
}

test('hospitality courses: hub lists 6 courses, neutral meta, no workshop selling', () => {
  const h = read('hospitality-courses/index.html');
  assert.ok(h.includes('<link rel="canonical" href="https://medjay.pro/hospitality-courses/">'));
  assert.ok(h.includes('<li><a href="/hospitality-courses/">Hospitality Courses</a></li>'));
  for (const [slug, name] of COURSES) {
    assert.ok(h.includes(name), `hub lists ${name}`);
    assert.ok(h.includes(`href="/hospitality-courses/${slug}/"`), `hub links ${slug}`);
  }
  const main = rendered(h.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1]);
  assert.ok(!/workshop/i.test(main), 'no workshop selling on hub');
  assert.ok(!/price|exam|certificate/i.test(main), 'no price/exam/certificate claims on hub');
  assert.match(main, /5 days · Self-study · Level 1 · Free/);
});

test('hospitality courses: 6 course pages and 30 day pages exist with canonicals', () => {
  for (const [slug, name] of COURSES) {
    const p = `hospitality-courses/${slug}/index.html`;
    assert.ok(existsSync(join(ROOT, p)), p);
    const h = read(p);
    assert.ok(h.includes(`<link rel="canonical" href="https://medjay.pro/hospitality-courses/${slug}/">`));
    assert.ok(h.includes(name));
    const main = rendered(h.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1]);
    assert.ok(!/workshop/i.test(main), `no workshop selling on ${slug}`);
    assert.ok(!/price|exam|certificate|video/i.test(main), `no price/exam/certificate/video claims on ${slug}`);
    for (let d = 1; d <= 5; d++) {
      const dp = `hospitality-courses/${slug}/day-${d}/index.html`;
      assert.ok(existsSync(join(ROOT, dp)), dp);
      const dh = read(dp);
      assert.ok(dh.includes(`<link rel="canonical" href="https://medjay.pro/hospitality-courses/${slug}/day-${d}/">`));
      assert.match(dh, /Today(?:'|&#x27;)s Objectives \(KASU\)/);
      assert.ok(dh.includes('id="quiz"'), `${dp} carries the guide quiz`);
      for (const m of dh.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
    }
  }
});

test('hospitality courses: old /hospitality/ page gone, redirect in place', () => {
  assert.ok(!existsSync(join(ROOT, 'hospitality/index.html')));
  const r = read('_redirects');
  assert.ok(r.includes('/hospitality/ /hospitality-courses/ 301'));
  assert.ok(r.includes('/hospitality/index.html /hospitality-courses/ 301'));
});

test('hospitality courses: each day page embeds its own video facade', () => {
  const VIDEOS = {
    'hotel-front-office-essentials': ['Jd4zpRrHYII', 'E3UiPd20YEo', 'm_RKeuTMJOI', '0FhnOol-Bg0', '7nn2phX8Lh0'],
    'hotel-reservations-essentials': ['qdRMmQlz8Fo', 'XTEOhe049O4', 'uZj7Pkhz2uI', 'mi-f7B7PzEQ', 'ryxcxPi5GwY'],
    'guest-service-service-recovery-essentials': ['2OCnEsIGDBg', 'Dl6TOEA5oXo', '6ubrMOUBXz8', '0HzxSuQaBRA', 'UMulma59kZs'],
    'hotel-sales-essentials': ['GVCMIsnsi4Y', 'zKoA76WeS38', 'cCkKNm8qimQ', '_KNqeKbMgAc', '0F1mXFcwbtY'],
    'hotel-fb-upselling-essentials': ['OuNCHck0I6A', '4y2Exbg0LM0', 'xvbk7Pe0L8k', 'cwGgIMX-3RY', 'qN1xE8YGKW4'],
    'hotel-team-leader-essentials': ['nJpqad4kMug', 'c_IPNjZV82U', 'RoWgLxY1BtQ', '6WomV1DsrOE', 'bva_4R0EPUY'],
  };
  for (const [slug, ids] of Object.entries(VIDEOS)) {
    ids.forEach((vid, i) => {
      const dh = read(`hospitality-courses/${slug}/day-${i + 1}/index.html`);
      assert.ok(dh.includes(`class="yt-facade" data-vid="${vid}"`), `${slug} day ${i + 1} facade ${vid}`);
      assert.ok(dh.includes('youtube-nocookie.com/embed/'), `${slug} day ${i + 1} embed script`);
    });
  }
});
