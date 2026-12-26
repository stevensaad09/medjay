// SEO batch 2: workshop JSON-LD, section social images, the --check
// coverage rule, hreflang, the 22 Advanced course pages, the longer hub
// copy and the 155-character meta description limit.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
import { join, relative, sep, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';
import { ogFor } from '../functions/_lib/og.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ORIGIN = 'https://medjay.pro';
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SKIP = ['.git', 'node_modules', 'tests', 'tools', 'functions', 'dashboard', 'files'];

function htmlPages(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.includes(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) htmlPages(full, out);
    else if (name === 'index.html') out.push(relative(ROOT, full).split(sep).join('/'));
  }
  return out;
}
const PAGES = htmlPages();
const pathOf = (f) => (f === 'index.html' ? '/' : '/' + f.replace(/index\.html$/, ''));
const fileOf = (p) => p.slice(1) + 'index.html';
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const metaOf = (h, attr) => decode((h.match(new RegExp(`<meta ${attr} content="([^"]*)"`)) || [, ''])[1]);
const noindex = (h) => /<meta name="robots" content="[^"]*noindex/.test(h);
const graph = (h) => {
  const m = h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'JSON-LD present');
  return JSON.parse(m[1])['@graph'];
};
const byType = (g, t) => g.find((n) => n['@type'] === t);
const mainOf = (h) => h.match(/<main[^>]*>([\s\S]*?)<\/main>/)[1].replace(/<!--[\s\S]*?-->/g, ' ');

const SLUGS = ['retail-sales', 'counter-sales', 'tele-sales', 'b2b-sales', 'customer-service', 'call-center', 'team-leader', 'assistant-manager', 'store-manager', 'area-manager', 'sales-manager'].map((s) => `${s}-essentials`);
const TOPICS = readdirSync(join(ROOT, 'workshops')).filter((n) => statSync(join(ROOT, 'workshops', n)).isDirectory());

test('workshops: 10 topic pages each in EN and AR carry a Service without a price', () => {
  assert.equal(TOPICS.length, 10);
  for (const l of ['', '/ar']) {
    for (const t of TOPICS) {
      const p = `${l}/workshops/${t}/`;
      const h = read(fileOf(p));
      const g = graph(h);
      assert.ok(byType(g, 'Organization'), `${p}: Organization`);
      assert.equal(byType(g, 'BreadcrumbList').itemListElement.length, 3, `${p}: breadcrumb`);
      const s = byType(g, 'Service');
      assert.equal(s.url, ORIGIN + p);
      assert.equal(s.provider['@id'], `${ORIGIN}/#organization`);
      assert.equal(s.areaServed.name, 'United Arab Emirates');
      assert.deepEqual(s.availableChannel.availableLanguage, ['en', 'ar']);
      assert.ok(!('offers' in s), `${p}: price is on request, so no offers`);
    }
    const hub = graph(read(fileOf(`${l}/workshops/`)));
    const list = JSON.stringify(hub);
    for (const t of TOPICS) assert.ok(list.includes(`${ORIGIN}${l}/workshops/${t}/`), `${l} hub lists ${t}`);
  }
});

test('social images: each new section has its own 1200x630 image', () => {
  for (const [p, img] of [['/workshops/', 'workshops'], ['/ar/workshops/closing/', 'workshops-ar'], ['/hospitality-courses/', 'hospitality-courses'],
    ['/books/', 'books'], ['/ar/books/', 'books-ar'], ['/info/stevensaad/', 'about'], ['/ar/info/stevensaad/', 'about-ar'],
    ['/courses/advanced/retail-sales-essentials/', 'advanced'], ['/ar/courses/advanced/retail-sales-essentials/', 'advanced-ar']]) {
    assert.equal(ogFor(p).url, `${ORIGIN}/assets/og/${img}.jpg`);
    assert.ok(existsSync(join(ROOT, `assets/og/${img}.jpg`)), img);
    assert.ok(read(fileOf(p)).includes(`<meta property="og:image" content="${ORIGIN}/assets/og/${img}.jpg">`), `${p} uses it`);
  }
});

test('coverage: every indexable page has JSON-LD, its section image and a description of 155 characters or less', () => {
  for (const f of PAGES) {
    const h = read(f);
    if (noindex(h)) continue;
    const p = pathOf(f);
    graph(h);
    if (p !== '/' && p !== '/ar/') assert.ok(!/og:image" content="[^"]*\/og\/home(-ar)?\.jpg/.test(h), `${p}: home social image`);
    const d = metaOf(h, 'name="description"');
    assert.ok(d.length > 40 && d.length <= 155, `${p}: description is ${d.length} characters`);
    for (const a of ['property="og:description"', 'name="twitter:description"']) assert.ok(metaOf(h, a).length <= 200, `${p}: ${a}`);
  }
});

test('hreflang: every indexable page with a static twin links en, ar and x-default', () => {
  for (const f of PAGES) {
    const h = read(f);
    if (noindex(h)) continue;
    const en = pathOf(f).replace(/^\/ar\//, '/');
    const ar = '/ar' + en;
    if (!existsSync(join(ROOT, fileOf(en))) || !existsSync(join(ROOT, fileOf(ar)))) continue;
    for (const [lang, to] of [['en', en], ['ar', ar], ['x-default', en]]) {
      assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="${ORIGIN}${to}">`), `${f}: hreflang ${lang}`);
    }
  }
});

test('seo-build --check fails on an indexable page without JSON-LD or with the home image', () => {
  const dir = mkdtempSync(join(tmpdir(), 'medjay-seo-'));
  try {
    for (const f of [...PAGES, 'functions/_data/site-seo.json']) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      copyFileSync(join(ROOT, f), join(dir, f));
    }
    const run = () => {
      const r = spawnSync(process.execPath, [join(ROOT, 'tools/seo-build.mjs'), '--check'], { cwd: dir, encoding: 'utf8' });
      return { code: r.status, out: r.stdout + r.stderr };
    };
    assert.equal(run().code, 0, 'the copied site passes');
    mkdirSync(join(dir, 'new-section'));
    const page = (robots) => `<!DOCTYPE html><html lang="en"><head><title>New | MEDJAY</title>${robots}
<meta name="description" content="A new page."><link rel="canonical" href="${ORIGIN}/new-section/">
<meta property="og:url" content="${ORIGIN}/new-section/"></head><body><main><h1>New</h1></main></body></html>`;
    writeFileSync(join(dir, 'new-section/index.html'), page(''));
    const bad = run();
    assert.notEqual(bad.code, 0, 'an uncovered indexable page fails');
    assert.match(bad.out, /\/new-section\/.*JSON-LD/);
    assert.match(bad.out, /\/new-section\/.*home social image/);
    writeFileSync(join(dir, 'new-section/index.html'), page('<meta name="robots" content="noindex">'));
    assert.doesNotMatch(run().out, /\/new-section\/.*(no JSON-LD|home social image)/, 'noindex pages are exempt');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('advanced courses: 22 detail pages with copy, buy links, Level 1 link and structured data', () => {
  for (const l of ['', '/ar']) {
    const hub = read(fileOf(`${l}/courses/advanced/`));
    for (const slug of SLUGS) {
      const p = `${l}/courses/advanced/${slug}/`;
      const h = read(fileOf(p));
      const main = mainOf(h);
      assert.ok(h.includes(`<link rel="canonical" href="${ORIGIN}${p}">`), `${p}: canonical`);
      assert.equal((h.match(/<h1/g) || []).length, 1, `${p}: one h1`);
      assert.ok(main.includes('$29') && main.includes('$39'), `${p}: prices`);
      assert.ok(main.includes(`href="${l}/courses/${slug}/"`), `${p}: free Level 1 link`);
      assert.ok(main.includes('class="faq-list'), `${p}: FAQ`);
      // Day titles live only in #outline, where advanced-outlines.test.js
      // checks them word for word; nowhere else may carry an invented one.
      const rest = main.replace(/<section id="outline">[\s\S]*?<\/section>/, '');
      assert.ok(!/Day \d+:|اليوم \d+:/.test(rest), `${p}: no day titles outside #outline`);
      // Same checkout links as the hub card, and the hub keeps its anchor.
      const buys = [...new Set([...main.matchAll(/href="(https:\/\/[^"]*(?:payhip|gumroad)\.com[^"]*)"/g)].map((m) => m[1]))];
      assert.equal(buys.length, 2, `${p}: one PDF and one video checkout`);
      const at = hub.indexOf(`id="${slug}"`);
      assert.ok(at > -1, `${l} hub anchor #${slug}`);
      const card = hub.slice(at, hub.indexOf('</article>', at));
      for (const b of buys) assert.ok(card.includes(`href="${b}"`), `${p}: same checkout as the hub`);
      assert.ok(card.includes(`href="${p}"`), `${l} hub card links to ${p}`);

      const g = graph(h);
      assert.ok(byType(g, 'BreadcrumbList'));
      const c = byType(g, 'Course');
      assert.equal(c.provider['@id'], `${ORIGIN}/#organization`);
      assert.ok(c.inLanguage);
      assert.deepEqual(c.offers.map((o) => [Number(o.price), o.priceCurrency]).sort(), [[29, 'USD'], [39, 'USD']]);
      assert.deepEqual(c.offers.map((o) => o.url).sort(), [...buys].sort());
      const inst = [c.hasCourseInstance].flat()[0];
      assert.match(inst.courseMode, /^online$/i);
      assert.equal(inst.courseWorkload, 'P10D');
    }
  }
});

test('advanced courses: the 22 pages are in the sitemap with en/ar alternates', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  const blocks = [...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map((m) => m[0]);
  for (const slug of SLUGS) {
    const en = `${ORIGIN}/courses/advanced/${slug}/`;
    const ar = `${ORIGIN}/ar/courses/advanced/${slug}/`;
    for (const u of [en, ar]) {
      const b = blocks.filter((x) => x.includes(`<loc>${u}</loc>`));
      assert.equal(b.length, 1, u);
      assert.ok(b[0].includes(`hreflang="en" href="${en}"`) && b[0].includes(`hreflang="ar" href="${ar}"`), `${u}: alternates`);
    }
  }
});

test('hub copy: the thin hubs carry H2 sections, a FAQ and at least 300 words', () => {
  for (const p of ['/founders/', '/ar/founders/', '/info/stevensaad/', '/ar/info/stevensaad/', '/job-seekers/', '/ar/job-seekers/', '/articles/', '/books/', '/ar/books/', '/hospitality-courses/']) {
    const main = mainOf(read(fileOf(p)));
    assert.ok((main.match(/<h2/g) || []).length >= 3, `${p}: H2 sections`);
    assert.ok(main.includes('class="faq-list'), `${p}: FAQ`);
    assert.ok(main.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length >= 300, `${p}: words`);
    for (const m of main.matchAll(/href="(\/[^"#]*)/g)) {
      const [path] = m[1].split('?');
      if (/^\/articles\/[a-z0-9-]+\/$/.test(path)) continue; // served from D1
      assert.ok(existsSync(join(ROOT, path.endsWith('/') ? fileOf(path) : path.slice(1))), `${p}: broken link ${path}`);
    }
  }
});
