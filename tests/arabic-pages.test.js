// Arabic version, Phase 1 (Steven, 8 Dec 2026): all 8 money pages —
// Arabic homepage, founder info page, and the 6 program sales pages.
// Pure Egyptian, current colours only (Navy + Gold), Rule 1 terms stay
// in English and are explained, never literally translated. No PDF work.
// Sales pages carry the honesty notice before the first buy button.
// The العربية toggle is hidden from English pages until launch (Steven,
// 8 Dec 2026): English twins carry hreflang only, no visible toggle.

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
  { file: 'ar/programs/index.html', url: 'https://medjay.pro/ar/programs/', en: 'programs/index.html', enUrl: 'https://medjay.pro/programs/', sales: true, prices: ['$497', '$597', 'AED 1,274', 'AED 1,642', 'AED 10,000', '$4,900', '$7,900', '$12,900', '$29', '$39'] },
  { file: 'ar/programs/uae-real-estate/index.html', url: 'https://medjay.pro/ar/programs/uae-real-estate/', en: 'programs/uae-real-estate/index.html', enUrl: 'https://medjay.pro/programs/uae-real-estate/', sales: true, prices: ['AED 1,274', 'AED 1,642', '$597', '$497', '$347', '$447'] },
  { file: 'ar/programs/uae-real-estate-video/index.html', url: 'https://medjay.pro/ar/programs/uae-real-estate-video/', en: 'programs/uae-real-estate-video/index.html', enUrl: 'https://medjay.pro/programs/uae-real-estate-video/', sales: true, prices: ['$597', 'AED 2,192', 'AED 1,274', 'AED 1,642'] },
  { file: 'ar/programs/uae-beginner-kit-video/index.html', url: 'https://medjay.pro/ar/programs/uae-beginner-kit-video/', en: 'programs/uae-beginner-kit-video/index.html', enUrl: 'https://medjay.pro/programs/uae-beginner-kit-video/', sales: true, prices: ['$497', 'AED 1,825', 'AED 1,642'] },
  { file: 'ar/programs/uae-real-estate-enterprise/index.html', url: 'https://medjay.pro/ar/programs/uae-real-estate-enterprise/', en: 'programs/uae-real-estate-enterprise/index.html', enUrl: 'https://medjay.pro/programs/uae-real-estate-enterprise/', sales: true, prices: ['AED 17,995', 'AED 29,013', 'AED 47,375', '$4,900', '$7,900', '$12,900'] },
  { file: 'ar/programs/rak-real-estate-enterprise/index.html', url: 'https://medjay.pro/ar/programs/rak-real-estate-enterprise/', en: 'programs/rak-real-estate-enterprise/index.html', enUrl: 'https://medjay.pro/programs/rak-real-estate-enterprise/', sales: true, prices: ['AED 10,000', '$2,723'] },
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
  ['/ar/programs/', 'البرامج'],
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
    // Dec 2026 blank-screen fix: the 341KB font CSS must NOT be a
    // render-blocking stylesheet (it delayed first paint to ~2.4s on
    // Slow 4G). It is preloaded and applied on load, with a noscript
    // fallback for no-JS browsers.
    assert.ok(h.includes('<link rel="preload" as="style" href="/assets/arabic-fonts.css"'), 'arabic-fonts.css preloaded (non-blocking)');
    assert.ok(h.includes('<noscript><link rel="stylesheet" href="/assets/arabic-fonts.css"></noscript>'), 'fonts fallback without JS');
    // The noscript fallback is the only plain stylesheet link for the
    // fonts file; outside <noscript> it must only ever be preloaded.
    const noNoscript = h.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
    assert.ok(!noNoscript.includes('<link rel="stylesheet" href="/assets/arabic-fonts.css">'), 'fonts CSS is not render-blocking');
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

  if (p.sales) {
    test(`sales page carries the honesty notice before the first buy button: ${p.file}`, () => {
      const text = visible(read(p.file));
      const notice = 'مهم تعرف قبل ما تشتري';
      assert.ok(text.includes(notice), 'honesty notice present');
      // The notice must come before any buy / proposal CTA on the page.
      const buyAt = text.search(/اشترِ الآن|اطلب عرض سعر/);
      if (buyAt >= 0) {
        assert.ok(text.indexOf(notice) < buyAt, 'notice precedes the first buy/proposal button');
      }
      // Checkout links (Gumroad / Payhip) are kept, never removed — on
      // pages that have a buy button. The hub has none: its cards link
      // to the program pages, each of which carries its own notice.
      if (buyAt >= 0) {
        assert.ok(/gumroad\.com|payhip\.com/i.test(read(p.file)), 'checkout links kept');
      }
    });

    test(`sales page prices are unchanged from the English source: ${p.file}`, () => {
      const text = visible(read(p.file));
      for (const price of p.prices) {
        assert.ok(text.includes(price), `price present unchanged: ${price}`);
      }
    });
  } else {
    test(`arabic page has no buy button, so no honesty notice is required: ${p.file}`, () => {
      const h = read(p.file);
      assert.ok(!/gumroad\.com|payhip\.com/i.test(h), 'no checkout links');
      assert.ok(!/اشترِ الآن|Buy Now/i.test(visible(h)), 'no buy button');
    });
  }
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

test('Blank-screen fix (Dec 2026): hero visible on first paint, skip link cannot widen the page', () => {
  for (const p of AR) {
    const h = read(p.file);
    // Skip link: clip technique, never left:-9999px (in RTL that created
    // ~10,000px of horizontal overflow and loaded a blank navy screen).
    assert.ok(!/\.skip-link\{[^}]*left:-9999px/.test(h), `${p.file}: no left:-9999px skip link`);
    assert.ok(h.includes('clip-path:inset(50%)'), `${p.file}: skip link hidden with clip`);
    assert.ok(h.includes('.skip-link:focus'), `${p.file}: skip link shows on focus`);
    // Observer must fire early and must have a safety net: threshold 0,
    // 200px rootMargin, immediate in-view reveal, 1s fallback.
    assert.ok(h.includes('threshold:0'), `${p.file}: observer threshold 0`);
    assert.ok(h.includes("rootMargin:'0px 0px 200px 0px'"), `${p.file}: observer rootMargin 200px`);
    assert.ok(h.includes('revealInView()'), `${p.file}: in-view reveal on load`);
    assert.ok(h.includes('setTimeout(() => { if (revealedByObserver === 0)'), `${p.file}: 1s safety net`);
  }
  // Hero content carries no .reveal class: visible on first paint.
  const home = read('ar/index.html');
  for (const el of ['<p class="tagline-small">', '<span class="eyebrow">', '<h1>', '<p class="lede">', '<div class="trust-line">']) {
    assert.ok(home.includes(el), `hero element visible without reveal: ${el}`);
  }
  assert.ok(!home.includes('<p class="tagline-small reveal">'), 'hero tagline has no reveal class');
  assert.ok(!home.includes('<h1 class="reveal">'), 'hero h1 has no reveal class');
  // Info page: its only content blocks carry no .reveal class.
  const info = read('ar/info/stevensaad/index.html');
  assert.ok(info.includes('<div class="founder-copy">'), 'founder copy visible without reveal');
  assert.ok(info.includes('<div class="credentials">'), 'credentials visible without reveal');
  // RTL safety net: no horizontal overflow can widen the page again.
  const ar = read('assets/arabic.css');
  assert.ok(ar.includes('overflow-x: clip'), 'arabic.css clips horizontal overflow');
});

test('Toggle hidden until launch: no English page shows an العربية toggle', () => {
  // Steven, 8 Dec 2026: the العربية button stays hidden until all Arabic
  // pages are ready. English twins carry hreflang only; the /ar/ URLs
  // still work directly and stay in the sitemap. Restore the toggle at
  // launch by re-adding the anchor to the 8 English twins.
  for (const p of AR) {
    const en = read(p.en);
    assert.ok(!/<a class="lang-toggle"/.test(en), `${p.en}: no visible toggle`);
    assert.ok(!en.includes('>العربية</a>'), `${p.en}: no العربية button`);
    // The Arabic page keeps its English toggle back.
    const ar = read(p.file);
    assert.ok(ar.includes(`<a class="lang-toggle" href="${p.enUrl.replace('https://medjay.pro', '')}" lang="en" hreflang="en">English</a>`), `${p.file}: English toggle kept`);
  }
});
