// SEO batch 1: server-rendered article lists, generated JSON-LD,
// 1200x630 social images, trailing-slash article URLs, links and the
// Related block in articles.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

import { onRequestGet as articlePage } from '../functions/articles/[slug].js';
import { onRequestGet as articlesIndex } from '../functions/articles/index.js';
import { onRequestGet as jobSeekers } from '../functions/job-seekers/index.js';
import { onRequestGet as founders } from '../functions/founders/index.js';
import { onRequestGet as arJobSeekers } from '../functions/ar/job-seekers/index.js';
import { onRequestGet as arFounders } from '../functions/ar/founders/index.js';
import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';
import { renderArticleContent, stripMarkdown, nextStepFor } from '../functions/_lib/articles.js';
import { ogFor } from '../functions/_lib/og.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function htmlPages(dir = ROOT, out = []) {
  for (const name of readdirSync(dir)) {
    if (['.git', 'node_modules', 'tests', 'tools', 'functions', 'dashboard', 'files'].includes(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) htmlPages(full, out);
    else if (name === 'index.html') out.push(relative(ROOT, full).split(sep).join('/'));
  }
  return out;
}
const PAGES = htmlPages();
const pathOf = (f) => (f === 'index.html' ? '/' : '/' + f.replace(/index\.html$/, ''));
const ldOf = (html) => {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
};
const graph = (html) => ldOf(html)['@graph'];
const nodes = (html, type) => graph(html).filter((n) => n['@type'] === type);

// ---------------------------------------------------------------- D1 fake

function db({ audienceColumn = true } = {}) {
  const raw = new DatabaseSync(':memory:');
  raw.exec(`CREATE TABLE articles (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
    content TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    ${audienceColumn ? ", audience TEXT NOT NULL DEFAULT 'general'" : ''});
    CREATE TABLE comments (id INTEGER PRIMARY KEY AUTOINCREMENT, article_id INTEGER, author_name TEXT, rating INTEGER, comment_text TEXT, created_at TEXT);`);
  const rows = [
    ['how-to-write-a-cv-that-gets-interviews-uae', 'UAE CV Format: Write a CV That Gets Interviews', 'Start with [the free course](/job-seekers/first-job/).\n\nSee https://example.com/guide. And [bad](javascript:alert(1)).', 'CV excerpt', 'job-seekers', '2026-12-03 09:00:00'],
    ['job-application-emails-that-get-replies', 'Job Application Email: 2 Templates That Get Replies', 'x', 'Email excerpt', 'job-seekers', '2026-12-02 09:00:00'],
    ['fix-your-linkedin-profile-before-you-apply', 'LinkedIn Profile Tips for UAE Job Seekers: 5 Fixes', 'x', 'LinkedIn excerpt', 'job-seekers', '2026-12-01 09:00:00'],
    ['first-pitch', 'Your First Pitch', 'x', 'Founder <excerpt>', 'founders', '2026-11-20 09:00:00'],
    ['real-estate-sales-training-dubai-after-rera', 'Real Estate Sales Training in Dubai', 'x', 'RERA excerpt', 'general', '2026-11-10 09:00:00'],
  ];
  for (const [slug, title, content, excerpt, audience, created] of rows) {
    if (audienceColumn) {
      raw.prepare('INSERT INTO articles (slug, title, content, excerpt, published, audience, created_at) VALUES (?, ?, ?, ?, 1, ?, ?)').run(slug, title, content, excerpt, audience, created);
    } else {
      raw.prepare('INSERT INTO articles (slug, title, content, excerpt, published, created_at) VALUES (?, ?, ?, ?, 1, ?)').run(slug, title, content, excerpt, created);
    }
  }
  raw.prepare("INSERT INTO articles (slug, title, content, excerpt, published) VALUES ('draft', 'Draft', 'x', 'x', 0)").run();
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    first: async () => raw.prepare(sql).get(...args) ?? null,
  });
  return { prepare: (sql) => stmt(sql) };
}

const ASSETS = {
  fetch: async (req) => {
    const p = new URL(req.url).pathname;
    const file = join(ROOT, p, 'index.html');
    return existsSync(file) ? new Response(readFileSync(file), { status: 200 }) : new Response('nf', { status: 404 });
  },
};
const ctx = (url, env, params = {}) => ({ request: new Request(url), env, params, next: async () => new Response('next'), waitUntil() {} });

// ------------------------------------------------- 1. server-side lists

test('/articles/: every published article is a real <a href> card in the HTML, newest first', async () => {
  const res = await articlesIndex(ctx('https://medjay.pro/articles/', { DB: db(), ASSETS }));
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Cache-Control'), /s-maxage=300/);
  const html = await res.text();
  const grid = html.match(/<div class="articles-grid" id="articles-grid" data-ssr="1">([\s\S]*?)<\/div>/);
  assert.ok(grid, 'grid filled and marked data-ssr');
  assert.ok(!grid[1].includes('Loading articles'), 'no loading placeholder');
  const hrefs = [...grid[1].matchAll(/<a class="article-card" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(hrefs, [
    '/articles/how-to-write-a-cv-that-gets-interviews-uae/',
    '/articles/job-application-emails-that-get-replies/',
    '/articles/fix-your-linkedin-profile-before-you-apply/',
    '/articles/first-pitch/',
    '/articles/real-estate-sales-training-dubai-after-rera/',
  ]);
  assert.match(grid[1], /<time datetime="2026-12-03T09:00:00.000Z">December 3, 2026<\/time>/);
  assert.match(grid[1], /<p>Founder &lt;excerpt&gt;<\/p>/, 'excerpt escaped');
  assert.ok(!grid[1].includes('/articles/draft/'), 'drafts are never listed');
  assert.ok(html.includes('if(!grid || grid.dataset.ssr) return;'), 'client script skips the fetch when rendered');
});

test('/job-seekers/: only job-seeker articles; /ar/job-seekers/ links the Arabic twins with Arabic titles', async () => {
  let html = await (await jobSeekers(ctx('https://medjay.pro/job-seekers/', { DB: db(), ASSETS }))).text();
  let grid = html.match(/id="articles-grid"[^>]*data-ssr="1">([\s\S]*?)<\/div>/)[1];
  assert.equal((grid.match(/class="article-card"/g) || []).length, 3);
  assert.ok(!grid.includes('first-pitch'));
  html = await (await arJobSeekers(ctx('https://medjay.pro/ar/job-seekers/', { DB: db(), ASSETS }))).text();
  grid = html.match(/id="articles-grid"[^>]*data-ssr="1">([\s\S]*?)<\/div>/)[1];
  assert.ok(grid.includes('href="/ar/articles/how-to-write-a-cv-that-gets-interviews-uae/"'));
  assert.ok(grid.includes('صيغة السيرة الذاتية في الإمارات: CV يجيب مقابلات'), 'Arabic title from the static twin');
  assert.ok(grid.includes('اقرا المقال ←'));
});

test('/founders/ and /ar/founders/: section shown with founder articles only, hidden when there are none', async () => {
  for (const [fn, url] of [[founders, 'https://medjay.pro/founders/'], [arFounders, 'https://medjay.pro/ar/founders/']]) {
    const html = await (await fn(ctx(url, { DB: db(), ASSETS }))).text();
    assert.match(html, /<div id="founder-articles">/, 'hidden removed');
    const grid = html.match(/id="founder-articles-grid"[^>]*data-ssr="1">([\s\S]*?)<\/div>/)[1];
    assert.ok(grid.includes('href="/articles/first-pitch/"'));
    assert.equal((grid.match(/class="article-card"/g) || []).length, 1);
  }
  const empty = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }), all: async () => ({ results: [] }) }) };
  const html = await (await founders(ctx('https://medjay.pro/founders/', { DB: empty, ASSETS }))).text();
  assert.match(html, /<div id="founder-articles" hidden>/, 'stays hidden with no founder articles');
});

test('article lists fall back to the static page (script still loads) when D1 fails', async () => {
  const broken = { prepare: () => { throw new Error('D1 down'); } };
  const res = await articlesIndex(ctx('https://medjay.pro/articles/', { DB: broken, ASSETS }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  const html = await res.text();
  assert.ok(html.includes('Loading articles…') && !html.includes('data-ssr'));
});

// ------------------------------------------------- 2. structured data

test('seo-build --check: every static page matches the generator (rerun is a no-op)', () => {
  const out = execFileSync(process.execPath, ['tools/seo-build.mjs', '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert.match(out, /up to date/);
});

test('every static page with JSON-LD parses; every inner page has one BreadcrumbList ending at itself', () => {
  for (const f of PAGES) {
    const html = read(f);
    const ld = ldOf(html);
    if (!ld) continue;
    const p = pathOf(f);
    if (p === '/' || p === '/ar/') continue;
    const bc = nodes(html, 'BreadcrumbList');
    assert.equal(bc.length, 1, `${f}: one BreadcrumbList`);
    const items = bc[0].itemListElement;
    assert.equal(items[items.length - 1].item, `https://medjay.pro${p}`, `${f}: breadcrumb ends at the page`);
    items.forEach((it, i) => assert.equal(it.position, i + 1));
  }
});

test('homepage: Organization with logo and footer social sameAs, plus WebSite', () => {
  const html = read('index.html');
  const org = nodes(html, 'Organization')[0];
  assert.equal(org.name, 'MEDJAY');
  assert.equal(org.url, 'https://medjay.pro/');
  assert.ok(org.logo);
  for (const u of org.sameAs) assert.ok(html.includes(`href="${u}"`), `sameAs ${u} is linked on the site`);
  assert.equal(nodes(html, 'WebSite').length, 1);
});

test('/info/stevensaad/ (and /ar/): Person works for MEDJAY, sameAs includes stevensaad.com', () => {
  for (const f of ['info/stevensaad/index.html', 'ar/info/stevensaad/index.html']) {
    const person = nodes(read(f), 'Person')[0];
    assert.equal(person.name, 'Steven Saad');
    assert.equal(person.worksFor['@id'], 'https://medjay.pro/#organization');
    assert.ok(person.sameAs.includes('https://stevensaad.com/'));
    assert.equal(nodes(read(f), 'ProfilePage')[0].mainEntity['@id'], 'https://medjay.pro/#founder');
  }
});

const FREE = PAGES.filter((f) => /^(ar\/)?(courses\/(?!advanced\/)[a-z0-9-]+|founders\/first-customer|job-seekers\/first-job)\/index\.html$/.test(f));

test('free courses: Course with provider, inLanguage, free offer and an online CourseInstance', () => {
  assert.equal(FREE.length, 26, '11 Level 1 courses + First Customer + First Job, in English and Arabic');
  for (const f of FREE) {
    const html = read(f);
    const c = nodes(html, 'Course');
    assert.equal(c.length, 1, f);
    const course = c[0];
    assert.equal(course.provider['@type'], 'Organization');
    assert.equal(course.inLanguage, f.startsWith('ar/') ? 'ar' : 'en');
    assert.equal(course.isAccessibleForFree, true);
    assert.equal(course.offers.price, 0);
    assert.equal(course.hasCourseInstance.courseMode, 'Online');
    assert.match(course.hasCourseInstance.courseWorkload, /^PT\d/);
  }
});

test('paid programs: Course offers are the prices shown on the page', () => {
  const programs = PAGES.filter((f) => /^(ar\/)?programs\/[a-z0-9-]+\/index\.html$/.test(f) && !f.includes('uae-launch'));
  assert.equal(programs.length, 17, "9 English + 8 Arabic program pages");
  for (const f of programs) {
    const html = read(f);
    const course = nodes(html, 'Course')[0];
    assert.ok(course, f);
    const text = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    for (const o of [].concat(course.offers)) {
      const n = Number(o.price).toLocaleString('en-US');
      assert.ok(o.priceCurrency === 'USD' ? text.includes(`$${n}`) : text.includes(`${o.priceCurrency} ${n}`), `${f}: ${o.priceCurrency} ${o.price} on the page`);
    }
    assert.ok(course.hasCourseInstance.courseMode);
  }
});

test('Arabic article pages: Article with author Person, image, dates and mainEntityOfPage', () => {
  for (const f of PAGES.filter((x) => x.startsWith('ar/articles/') && x !== 'ar/articles/index.html')) {
    const html = read(f);
    assert.equal(nodes(html, 'BlogPosting').length, 0);
    const a = nodes(html, 'Article')[0];
    assert.ok(a.headline && a.description && a.datePublished && a.dateModified, f);
    assert.equal(a.author['@type'], 'Person');
    assert.equal(a.image.width, 1200);
    assert.equal(a.mainEntityOfPage['@id'], `https://medjay.pro${pathOf(f)}`);
  }
});

// ------------------------------------------------- 3. social images

test('og/twitter images: section image 1200x630 with alt on every page; the 512px icon is never og:image', () => {
  for (const f of PAGES) {
    const html = read(f);
    if (!html.includes('property="og:')) continue;
    const og = ogFor(pathOf(f));
    assert.ok(html.includes(`<meta property="og:image" content="${og.url}">`), `${f}: og:image`);
    assert.ok(html.includes('<meta property="og:image:width" content="1200">'), f);
    assert.ok(html.includes('<meta property="og:image:height" content="630">'), f);
    assert.match(html, /<meta property="og:image:alt" content="[^"]+">/, f);
    assert.ok(html.includes(`<meta name="twitter:image" content="${og.url}">`), `${f}: twitter:image`);
    assert.ok(!/og:image" content="[^"]*icon-512/.test(html), `${f}: no icon og:image`);
    assert.ok(existsSync(join(ROOT, new URL(og.url).pathname)), `${og.url} exists`);
  }
  assert.equal(ogFor('/ar/programs/uae-real-estate/').url, 'https://medjay.pro/assets/og/programs-ar.jpg');
  assert.equal(ogFor('/courses/advanced/').url, 'https://medjay.pro/assets/og/advanced.jpg');
  assert.equal(ogFor('/books/').url, 'https://medjay.pro/assets/og/books.jpg');
});

test('og images are 1200x630 JPEGs', () => {
  for (const name of readdirSync(join(ROOT, 'assets/og'))) {
    const buf = readFileSync(join(ROOT, 'assets/og', name));
    assert.equal(buf[0], 0xff); assert.equal(buf[1], 0xd8);
    // Find the SOF0/SOF2 marker for the frame size.
    let i = 2;
    while (i < buf.length) {
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        assert.equal(buf.readUInt16BE(i + 5), 630, `${name} height`);
        assert.equal(buf.readUInt16BE(i + 7), 1200, `${name} width`);
        break;
      }
      i += 2 + len;
    }
  }
});

// ------------------------------------------------- 4. trailing slash

test('article URLs: old form 301s to the trailing-slash form; canonical, og:url and hreflang use it', async () => {
  const env = { DB: db() };
  const params = { slug: 'how-to-write-a-cv-that-gets-interviews-uae' };
  const old = await articlePage(ctx('https://medjay.pro/articles/how-to-write-a-cv-that-gets-interviews-uae?ref=x', env, params));
  assert.equal(old.status, 301);
  assert.equal(old.headers.get('Location'), '/articles/how-to-write-a-cv-that-gets-interviews-uae/?ref=x');
  const html = await (await articlePage(ctx('https://medjay.pro/articles/how-to-write-a-cv-that-gets-interviews-uae/', env, params))).text();
  const url = 'https://medjay.pro/articles/how-to-write-a-cv-that-gets-interviews-uae/';
  assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(html.includes(`<meta property="og:url" content="${url}">`));
  assert.ok(html.includes(`<link rel="alternate" hreflang="en" href="${url}">`));
  assert.ok(html.includes('<meta property="og:image" content="https://medjay.pro/assets/og/articles.jpg">'));
  const g = graph(html);
  const a = g.find((n) => n['@type'] === 'Article');
  assert.equal(a.mainEntityOfPage['@id'], url);
  assert.equal(a.image.url, 'https://medjay.pro/assets/og/articles.jpg');
  assert.ok(a.datePublished && a.dateModified && a.author.name === 'Steven Saad');
  assert.deepEqual(g.find((n) => n['@type'] === 'BreadcrumbList').itemListElement.map((i) => i.item), ['https://medjay.pro/', 'https://medjay.pro/articles/', url]);
});

test('no article URL without a trailing slash is left in pages, llms.txt or the sitemap', async () => {
  const bad = /https:\/\/medjay\.pro\/(ar\/)?articles\/[a-z0-9-]+(?=["'<)\s])/;
  for (const f of [...PAGES, 'llms.txt']) assert.ok(!bad.test(read(f)), f);
  const xml = await (await sitemap({ env: { DB: db() } })).text();
  assert.ok(!bad.test(xml), 'sitemap');
  assert.ok(xml.includes('<loc>https://medjay.pro/articles/how-to-write-a-cv-that-gets-interviews-uae/</loc>'));
});

// ------------------------------------------------- 5. links + related

test('renderer: [anchor](url) links, bare URLs auto-linked, unsafe schemes left as text', () => {
  const html = renderArticleContent('Read [the course](/courses/) or https://medjay.pro/books/.\n\nOut: (https://example.com/a?b=1&c=2) and [x](javascript:alert(1)) <b>');
  assert.ok(html.includes('<a href="/courses/">the course</a>'));
  assert.ok(html.includes('<a href="https://medjay.pro/books/">https://medjay.pro/books/</a>.'), 'trailing period stays outside');
  assert.ok(html.includes('(<a href="https://example.com/a?b=1&amp;c=2" rel="noopener" target="_blank">https://example.com/a?b=1&amp;c=2</a>)'));
  assert.ok(!html.includes('href="javascript'));
  assert.ok(html.includes('&lt;b&gt;'));
  assert.equal(stripMarkdown('A [link](https://x.com) and **bold**'), 'A link and bold');
});

test('article page: Related block (same audience, max 3) and the matching course/program link', async () => {
  const html = await (await articlePage(ctx('https://medjay.pro/articles/how-to-write-a-cv-that-gets-interviews-uae/', { DB: db() }, { slug: 'how-to-write-a-cv-that-gets-interviews-uae' }))).text();
  assert.ok(html.includes('<a href="/job-seekers/first-job/">the free course</a>'), 'markdown link rendered');
  assert.ok(html.includes('<a href="https://example.com/guide" rel="noopener" target="_blank">'), 'bare URL linked');
  const related = html.slice(html.indexOf('<section id="related"'), html.indexOf('</section>', html.indexOf('<section id="related"')));
  assert.ok(related.includes('<a href="/job-seekers/first-job/">'), 'next step: First Job course');
  const cards = [...related.matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(cards, ['/articles/job-application-emails-that-get-replies/', '/articles/fix-your-linkedin-profile-before-you-apply/']);
});

test('article page works on a database without the audience column (migration 0004 not run)', async () => {
  const res = await articlePage(ctx('https://medjay.pro/articles/first-pitch/', { DB: db({ audienceColumn: false }) }, { slug: 'first-pitch' }));
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('<section id="related"'));
});

test('nextStepFor: audience first, then topic', () => {
  assert.equal(nextStepFor({ audience: 'job-seekers', slug: 'x' }).href, '/job-seekers/first-job/');
  assert.equal(nextStepFor({ audience: 'founders', slug: 'x' }).href, '/founders/first-customer/');
  assert.equal(nextStepFor({ audience: 'general', slug: 'real-estate-sales-training-dubai-after-rera' }).href, '/programs/uae-real-estate/');
  assert.equal(nextStepFor({ audience: 'general', slug: 'real-estate-sales-training-usa-after-license' }).href, '/programs/usa-real-estate/');
  assert.equal(nextStepFor({ audience: 'general', slug: 'batman-or-superman' }).href, '/courses/');
});

test('nextStepFor: general articles about contractors lead to the Selling to Contractors program', () => {
  assert.deepEqual(nextStepFor({ audience: 'general', slug: 'how-to-sell-to-contractors' }),
    { href: '/programs/selling-to-contractors/', en: 'Selling to Contractors: sales training for distribution teams', kind: 'Program' });
  assert.equal(nextStepFor({ slug: 'contractor-price-objections' }).href, '/programs/selling-to-contractors/', 'no audience means general');
  assert.equal(nextStepFor({ audience: 'founders', slug: 'how-to-sell-to-contractors' }).href, '/founders/first-customer/', 'audience still comes first');
});

test('nextStepFor: general articles about Ras Al Khaimah lead to the RAK Edition, before the real estate rule', () => {
  assert.deepEqual(nextStepFor({ audience: 'general', slug: 'real-estate-training-ras-al-khaimah' }),
    { href: '/programs/rak-real-estate-enterprise/', en: 'Enterprise Brokerage Program: RAK Edition', kind: 'Program' });
  assert.equal(nextStepFor({ slug: 'living-in-ras-al-khaimah' }).href, '/programs/rak-real-estate-enterprise/', 'no audience means general');
  assert.equal(nextStepFor({ audience: 'founders', slug: 'real-estate-training-ras-al-khaimah' }).href, '/founders/first-customer/', 'audience still comes first');
});

test('dashboard editor documents and inserts [anchor](url) links', () => {
  const h = read('dashboard/index.html');
  assert.ok(h.includes('[anchor text](https://example.com)'));
  assert.ok(h.includes('id="dash-link-btn"'));
});
