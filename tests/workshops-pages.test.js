// Workshops rebuild (22 Dec 2026): EN + AR main pages, 10 detail pages each
// with topic-specific KASU, 5-30 participants, no individual option.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

const SLUGS = ['first-contact','discovering-needs','objection-handling-art','follow-up','upselling','angry-customers','negotiation','closing','buying-psychology','leading-sales-team'];
const EN_TITLES = ['First Contact with the Customer','Discovering Customer Needs Through Questions','Objection Handling with A.R.T.','Follow-Up After First Contact','Upselling and Raising Purchase Value','Angry Customers and Complaints','Negotiation Without Quick Discounts','Closing Without Pressure','Psychology of the Buying Decision','Training New Salespeople and Leading a Sales Team'];

test('workshops main pages exist EN+AR with clickable topic titles and fixed form', () => {
  for (const [file, base] of [['workshops/index.html','/workshops/'], ['ar/workshops/index.html','/ar/workshops/']]) {
    const h = read(file);
    for (const slug of SLUGS) assert.ok(h.includes(`href="${base}${slug}/"`), `${file} links ${slug}`);
    for (const field of ['name="topic"','name="format"','name="language"','name="company"','name="preferred_date"','name="message"','name="team_size"']) {
      assert.ok(h.includes(field), `${file} form ${field}`);
    }
    for (const size of ['5–10','11–20','21–30']) assert.ok(h.includes(`value="${size}"`), `${file} team ${size}`);
    assert.ok(!h.includes('Just me'), `${file}: no Just me`);
    assert.ok(h.includes('5–30'), `${file}: 5-30 stated`);
  }
  const en = read('workshops/index.html');
  for (const t of EN_TITLES) assert.ok(en.includes(t), `EN title ${t}`);
  assert.ok(en.includes('<a class="lang-toggle" href="/ar/workshops/" lang="ar" hreflang="ar">العربية</a>'));
  const ar = read('ar/workshops/index.html');
  assert.match(ar, /<html lang="ar" dir="rtl">/);
  assert.ok(ar.includes('<a class="lang-toggle" href="/workshops/" lang="en" hreflang="en">English</a>'));
  assert.ok(ar.includes('شهادة على حسب الطلب'));
});

test('all 20 detail pages exist with KASU, facts and preselected-topic CTA', () => {
  SLUGS.forEach((slug, i) => {
    const en = read(`workshops/${slug}/index.html`);
    assert.ok(en.includes(EN_TITLES[i]), slug);
    for (const k of ['K Knowledge','A Attitude','S Skill','U Upskill']) assert.ok(en.includes(k), `${slug} ${k}`);
    assert.ok(en.includes('KASU (Knowledge, Attitude, Skill, Upskill) is a MEDJAY framework developed by Steven Saad.'));
    assert.ok(en.includes('5–30') && en.includes('Certificate on request') && en.includes('Price on request'));
    assert.ok(en.includes(`href="/workshops/?topic=${slug}#request"`), `${slug} CTA preselects topic`);
    assert.ok(!en.includes('Just me'));
    const arFile = `ar/workshops/${slug}/index.html`;
    assert.ok(existsSync(join(ROOT, arFile)), arFile);
    const ar = read(arFile);
    assert.match(ar, /<html lang="ar" dir="rtl">/);
    for (const k of ['K Knowledge المعرفة','A Attitude الاتجاه','S Skill المهارة','U Upskill الهدف الإضافي']) assert.ok(ar.includes(k), `${slug} AR ${k}`);
    assert.ok(ar.includes('5–30') && ar.includes('شهادة على حسب الطلب') && ar.includes('السعر عند الطلب'));
    assert.ok(ar.includes(`href="/ar/workshops/?topic=${slug}#request"`));
    assert.ok(ar.includes(`hreflang="en" href="https://medjay.pro/workshops/${slug}/"`));
    assert.ok(en.includes(`hreflang="ar" href="https://medjay.pro/ar/workshops/${slug}/"`));
  });
});
