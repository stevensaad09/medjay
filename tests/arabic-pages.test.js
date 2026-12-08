// Arabic version, Phase 1 first step (Steven, 8 Dec 2026): Arabic homepage
// and Arabic founder info page only. Pure Egyptian, current colours only
// (Navy + Gold), Rule 1 terms stay in English and are explained, never
// literally translated. No PDF work, no other Phase 1 pages yet.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const AR = [
  { file: 'ar/index.html', url: 'https://medjay.pro/ar/', en: 'index.html', enUrl: 'https://medjay.pro/' },
  { file: 'ar/info/stevensaad/index.html', url: 'https://medjay.pro/ar/info/stevensaad/', en: 'info/stevensaad/index.html', enUrl: 'https://medjay.pro/info/stevensaad/' },
];

// What a browser shows: <template> content, comments, scripts and styles removed.
function visible(html) {
  return html
    .replace(/<template[\s\S]*?<\/template>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
}

const AR_NAV = [
  ['/ar/', 'الرئيسية'],
  ['/books/', 'الكتب'],
  ['/ar/info/stevensaad/', 'عن ستيفن'],
  ['/programs/', 'البرامج'],
  ['/courses/', 'كورسات مجانية'],
  ['/courses/advanced/', 'كورسات متقدمة'],
  ['/founders/', 'المؤسسين'],
  ['/articles/', 'مقالات'],
  ['/job-seekers/', 'الباحثين عن شغل'],
  ['/ar/#contact', 'تواصل معانا'],
];

for (const p of AR) {
  test(`arabic page exists with rtl head: ${p.file}`, () => {
    assert.ok(existsSync(join(ROOT, p.file)), `${p.file} exists`);
    const h = read(p.file);
    assert.ok(h.includes('<html lang="ar" dir="rtl">'), 'lang="ar" dir="rtl"');
    assert.ok(h.includes(`<link rel="canonical" href="${p.url}">`), 'canonical is the Arabic URL');
    assert.ok(h.includes(`<meta property="og:url" content="${p.url}">`), 'og:url is the Arabic URL');
    assert.ok(h.includes('<meta property="og:locale" content="ar_EG">'), 'og:locale ar_EG');
    assert.ok(h.includes('"inLanguage": "ar"'), 'JSON-LD inLanguage ar');
    assert.ok(h.includes('<link rel="stylesheet" href="/assets/arabic.css">'), 'arabic.css linked');
    assert.ok(h.includes('<link rel="stylesheet" href="/assets/arabic-fonts.css">'), 'arabic-fonts.css linked');
    // hreflang pair + x-default, both directions
    assert.ok(h.includes(`<link rel="alternate" hreflang="en" href="${p.enUrl}">`), 'hreflang en');
    assert.ok(h.includes(`<link rel="alternate" hreflang="ar" href="${p.url}">`), 'hreflang ar');
    assert.ok(h.includes(`<link rel="alternate" hreflang="x-default" href="${p.enUrl}">`), 'hreflang x-default');
    // English twin carries the same pair
    const en = read(p.en);
    assert.ok(en.includes(`<link rel="alternate" hreflang="ar" href="${p.url}">`), `${p.en}: hreflang ar`);
    assert.ok(en.includes(`<link rel="alternate" hreflang="en" href="${p.enUrl}">`), `${p.en}: hreflang en`);
  });

  test(`arabic nav menu is the Arabic NAV, toggle outside it: ${p.file}`, () => {
    const h = read(p.file);
    const menus = [...h.matchAll(/<ul class="navlinks navlinks-ar">([\s\S]*?)<\/ul>/g)];
    assert.equal(menus.length, 1, 'one Arabic menu');
    const links = [...menus[0][1].matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><\/li>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(links, AR_NAV, 'Arabic menu links');
    // The language toggle sits outside the <ul>, so the English menu test
    // (identical menus) is unaffected, and the Arabic page carries it too.
    assert.ok(h.includes(`<a class="lang-toggle" href="${p.enUrl.replace('https://medjay.pro', '')}" lang="en" hreflang="en">English</a>`), 'toggle to English twin');
    assert.ok(!h.includes('<ul class="navlinks">'), 'no bare English menu class on the Arabic page');
  });

  test(`arabic page has no forbidden rendering: ${p.file}`, () => {
    const text = visible(read(p.file));
    for (const bad of ['إطار', 'نجمة', 'إطار الفن', 'سمسار', 'سماسرة', 'سمسرة', 'دورة', 'زبون', 'إغلاق الصفقة']) {
      assert.ok(!text.includes(bad), `forbidden rendering present: ${bad}`);
    }
  });

  test(`arabic page has no buy button, so no honesty notice is required: ${p.file}`, () => {
    const h = read(p.file);
    assert.ok(!/gumroad\.com|payhip\.com/i.test(h), 'no checkout links');
    assert.ok(!/اشترِ الآن|Buy Now/i.test(visible(h)), 'no buy button');
  });
}

test('Rule 1: framework A.R.T. stays English with each letter explained in Egyptian', () => {
  const h = visible(read('ar/index.html'));
  assert.ok(h.includes('framework A.R.T.'), 'term stays English: framework A.R.T.');
  assert.ok(h.includes('Acknowledge'), 'A explained');
  assert.ok(h.includes('Reframe'), 'R explained');
  assert.ok(h.includes('Transition'), 'T explained');
  assert.ok(!h.includes('إطار الفن'), 'literal translation forbidden');
  // A.R.T. / A.I.M. / framework never appear as an Arabic term anywhere
  assert.ok(!/إطار/.test(h), 'no إطار anywhere');
});

test('Arabic font is self-hosted and the RTL sheet keeps the current colours', () => {
  // The 8 woff2 files cannot ride the push-files flow (UTF-8 text only),
  // so this commit carries the identical font bytes as data URIs in
  // arabic-fonts.css, loaded only by /ar/ pages. Follow-up: commit the
  // woff2 files under assets/fonts/ from a machine with git push access
  // and switch these faces back to url() references.
  const fonts = read('assets/arabic-fonts.css');
  const faces = [...fonts.matchAll(/@font-face \{[^}]*font-weight: (\d+);[^}]*src: url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)];
  assert.equal(faces.length, 8, '8 data-URI faces (400/500/600/700 x arabic/latin)');
  for (const [, w, b64] of faces) {
    assert.ok(Buffer.from(b64, 'base64').subarray(0, 4).toString('latin1') === 'wOF2', `face ${w} decodes to wOF2`);
  }
  assert.ok(!existsSync(join(ROOT, 'assets/fonts/ibmplexsansarabic-400-arabic.woff2')), 'no binary woff2 in this commit (see note above)');
  const ar = read('assets/arabic.css');
  assert.ok(!/#4A1218|#F2ECE0|oxblood|ivory/i.test(ar), 'no new oxblood/ivory colours');
  assert.ok(ar.includes('var(--gold)'), 'reuses the live gold variable');
});

test('sitemap lists both Arabic pages with lastmod and hreflang alternates', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  for (const p of AR) {
    const block = xml.match(new RegExp(`<url>\\s*<loc>${p.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>[\\s\\S]*?</url>`));
    assert.ok(block, `sitemap lists ${p.url}`);
    assert.match(block[0], /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/, 'lastmod present');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="en" href="${p.enUrl}" />`), 'hreflang en');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="ar" href="${p.url}" />`), 'hreflang ar');
  }
  // The English twins carry the same alternates in their own entries.
  assert.ok(xml.includes('<xhtml:link rel="alternate" hreflang="ar" href="https://medjay.pro/ar/" />'));
  assert.ok(xml.includes('<xhtml:link rel="alternate" hreflang="ar" href="https://medjay.pro/ar/info/stevensaad/" />'));
});
