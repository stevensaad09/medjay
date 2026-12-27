// Article SEO (26 Dec 2026): migration 0008 (English titles and
// descriptions), old titles never shown, Arabic article pages, the
// /ar/articles/ index and the Arabic menu.
// Run from the repo root:
//   node --import ./tests/json-hook.js --test 'tests/*.test.js'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequestGet as articlePage } from '../functions/articles/[slug].js';
import { FORMER_TITLES } from '../functions/_lib/articles.js';
import { onRequestGet as arFounders } from '../functions/ar/founders/index.js';
import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';
import siteSeo from '../functions/_data/site-seo.json' with { type: 'json' };

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SLUGS = Object.keys(siteSeo.arArticles);
// Published after migration 0008; their English twins are added from the dashboard.
const FIRST_CUSTOMER = 'how-to-get-your-first-customer';
const FOUNDER_LED = 'founder-led-sales-sell-before-you-hire';
const FOUNDER_ARTICLES = [FIRST_CUSTOMER, FOUNDER_LED];
const OBJECTIONS = 'real-estate-objection-handling';
const CONTRACTORS = 'how-to-sell-to-contractors';
const RAK = 'real-estate-training-ras-al-khaimah';
const NEW_ARTICLES = [...FOUNDER_ARTICLES, OBJECTIONS, CONTRACTORS, RAK];
const MIGRATED = SLUGS.filter((s) => !NEW_ARTICLES.includes(s));
const KEEP_TITLE = ['how-to-become-a-real-estate-agent-in-dubai', 'what-happens-after-you-get-your-real-estate-license'];
const MIGRATION = read('migrations/0008_article_seo.sql');

function oldDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec(`CREATE TABLE articles (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
    content TEXT NOT NULL, excerpt TEXT NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 1, audience TEXT NOT NULL DEFAULT 'general',
    created_at TEXT NOT NULL DEFAULT '2026-12-01 09:00:00', updated_at TEXT NOT NULL DEFAULT '2026-12-01 09:00:00');
    CREATE TABLE comments (id INTEGER PRIMARY KEY, article_id INTEGER, author_name TEXT, rating INTEGER, comment_text TEXT, created_at TEXT);`);
  for (const slug of MIGRATED) {
    const title = FORMER_TITLES[slug] || `Kept ${slug}`;
    raw.prepare('INSERT INTO articles (slug, title, content, excerpt) VALUES (?, ?, ?, ?)').run(slug, title, `**${title}**\n\nBody text.`, 'old excerpt');
  }
  return raw;
}
const rows = (raw) => raw.prepare('SELECT * FROM articles ORDER BY id').all().map((r) => ({ ...r }));
async function page(raw, slug) {
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    first: async () => raw.prepare(sql).get(...args) ?? null,
  });
  const res = await articlePage({ request: new Request(`https://medjay.pro/articles/${slug}/`), env: { DB: { prepare: (s) => stmt(s) } }, params: { slug } });
  return res.text();
}

test('migration 0008: 13 new excerpts, 11 new titles, content and slugs untouched, safe to run twice', () => {
  const raw = oldDb();
  const before = rows(raw);
  raw.exec(MIGRATION);
  raw.exec(MIGRATION);
  const after = rows(raw);
  assert.equal(after.length, 13);
  after.forEach((a, i) => {
    assert.equal(a.slug, before[i].slug);
    assert.equal(a.content, before[i].content);
    assert.notEqual(a.excerpt, 'old excerpt', a.slug);
    assert.ok(a.excerpt.length <= 160, `${a.slug}: description length`);
    assert.equal(a.title === before[i].title, KEEP_TITLE.includes(a.slug), a.slug);
    assert.ok(a.updated_at > before[i].updated_at);
  });
  assert.equal(raw.prepare("SELECT count(*) n FROM articles_backup_20261226 WHERE excerpt = 'old excerpt'").get().n, 13, 'backup keeps the old values');
});

test('migration 0008: the commented rollback restores title, excerpt and content', () => {
  const raw = oldDb();
  const pick = (r) => r.map(({ slug, title, excerpt, content }) => ({ slug, title, excerpt, content }));
  const before = pick(rows(raw));
  raw.exec(MIGRATION);
  raw.exec("UPDATE articles SET content = 'changed'");
  const rollback = MIGRATION.slice(MIGRATION.indexOf('--   UPDATE articles SET')).split(';')[0].replace(/^-- ?/gm, '');
  raw.exec(rollback);
  assert.deepEqual(pick(rows(raw)), before);
});

test('old title as first paragraph is hidden before and after the migration; new values are on the page', async () => {
  const raw = oldDb();
  const body = (h) => h.match(/<div class="article-body">([\s\S]*?)<\/div>/)[1].trim();
  for (const slug of MIGRATED) assert.equal(body(await page(raw, slug)), '<p>Body text.</p>', `${slug} before`);
  raw.exec(MIGRATION);
  for (const slug of MIGRATED) assert.equal(body(await page(raw, slug)), '<p>Body text.</p>', `${slug} after`);
  const h = await page(raw, 'the-most-dangerous-words-in-sales');
  assert.ok(h.includes('<title>&quot;Create a Need&quot;: The Most Dangerous Words in Sales | MEDJAY</title>'));
  assert.ok(h.includes('<meta name="description" content="Why &quot;create a need&quot; turns selling'), 'escaped once');
  assert.ok(!h.includes('&amp;quot;'));
});

test('llms.txt, /job-seekers/first-90-days/ and /articles/ use the titles of migration 0008', () => {
  const raw = oldDb();
  raw.exec(MIGRATION);
  const by = Object.fromEntries(rows(raw).map((r) => [r.slug, r]));
  const llms = read('llms.txt');
  for (const [, title, slug, desc] of llms.matchAll(/- \[([^\]]+)\]\(https:\/\/medjay\.pro\/articles\/([a-z0-9-]+)\/\): (.+)/g)) {
    if (!KEEP_TITLE.includes(slug)) assert.equal(title, by[slug].title);
    assert.equal(desc, by[slug].excerpt);
  }
  const plan = read('job-seekers/first-90-days/index.html');
  for (const slug of SLUGS.filter((s) => s.startsWith('first-'))) assert.ok(plan.includes(`/">${by[slug].title}</a></h3>`), slug);
  for (const old of Object.values(FORMER_TITLES)) {
    for (const [f, text] of [['llms.txt', llms], ['first-90-days', plan]]) assert.ok(!text.includes(old), `${f}: ${old}`);
  }
});

test('Arabic articles: one title in <title>, og, twitter, JSON-LD and H1; one description; not repeated in the body', () => {
  for (const slug of SLUGS) {
    const h = read(`ar/articles/${slug}/index.html`);
    const { title, excerpt } = siteSeo.arArticles[slug]; // from the JSON-LD
    assert.ok(h.includes(`<title>${title} | MEDJAY</title>`), slug);
    assert.ok(h.includes(`<h1>${title}</h1>`), slug);
    // Steven asked for social titles without the brand on the newer articles.
    const social = NEW_ARTICLES.includes(slug) ? title : `${title} | MEDJAY`;
    for (const a of ['property="og:title"', 'name="twitter:title"']) assert.ok(h.includes(`<meta ${a} content="${social}">`), `${slug} ${a}`);
    for (const a of ['name="description"', 'property="og:description"', 'name="twitter:description"']) assert.ok(h.includes(`<meta ${a} content="${excerpt}">`), `${slug} ${a}`);
    const first = h.match(/<div class="article-body reveal">\s*(.*)/)[1];
    assert.ok(!/^<p><strong>[^<]*<\/strong><\/p>$/.test(first), `${slug}: no bold title paragraph`);
  }
});

test('Arabic first-week and first-month open with the advice; Dubai guide steps are h2', () => {
  const first = (s) => read(`ar/articles/${s}/index.html`).match(/<div class="article-body reveal">\s*(.*)/)[1];
  assert.ok(first('first-month-at-work-how-to-prove-yourself').startsWith('<p>في أول شهر، اتنقل'));
  assert.ok(first('first-week-at-work-how-to-settle-in').startsWith('<p>في أول أسبوع، شغلتك'));
  const h2 = [...read('ar/articles/how-to-become-a-real-estate-agent-in-dubai/index.html').matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.equal(h2.length, 8);
  assert.equal(h2.filter((t) => /^الخطوة [1-5]:/.test(t)).length, 5);
});

test('Arabic articles: 2 to 3 related links to other existing articles, before the comments', () => {
  // The newer articles link courses and other pages too (own tests below).
  for (const slug of MIGRATED) {
    const h = read(`ar/articles/${slug}/index.html`);
    const at = h.indexOf('<section id="related"');
    assert.ok(at > h.indexOf('id="article-body"') && at < h.indexOf('<section id="comments"'), slug);
    const block = h.slice(at, h.indexOf('</section>', at));
    assert.ok(block.includes('مقالات ذات صلة'));
    const links = [...block.matchAll(/class="article-card" href="\/ar\/articles\/([^"]+)\/"[\s\S]*?<h3>([^<]+)<\/h3>/g)];
    assert.ok(links.length >= 2 && links.length <= 3, slug);
    assert.equal(new Set(links.map((l) => l[1])).size, links.length);
    for (const [, target, title] of links) {
      assert.notEqual(target, slug);
      assert.equal(title, siteSeo.arArticles[target].title);
    }
  }
});

test('/ar/articles/: 18 articles in 4 groups with current titles, descriptions and dates', () => {
  const h = read('ar/articles/index.html');
  const main = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
  const cards = [...main.matchAll(/<a class="article-card" href="\/ar\/articles\/([^"]+)\/">\s*<span class="article-date"><time datetime="([^"]+)">[^<]+<\/time><\/span>\s*<h3>([^<]+)<\/h3>\s*<p>([^<]+)<\/p>/g)];
  assert.deepEqual(cards.map((c) => c[1]).sort(), [...SLUGS].sort());
  const dirs = readdirSync(new URL('../ar/articles/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory());
  assert.equal(cards.length, dirs.length, 'every Arabic article folder is listed');
  for (const [, slug, date, title, desc] of cards) {
    assert.deepEqual({ title, excerpt: desc, date }, siteSeo.arArticles[slug], slug);
  }
  assert.deepEqual([...main.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ['البحث عن شغل والاحتفاظ بيه', 'البيع العقاري', 'سيكولوجية البيع', 'للمؤسسين']);
});

test('/ar/articles/: hreflang pair in both heads and in the sitemap', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  for (const [file, loc] of [['articles/index.html', '/articles/'], ['ar/articles/index.html', '/ar/articles/']]) {
    const block = xml.split('<url>').find((u) => u.includes(`<loc>https://medjay.pro${loc}</loc>`));
    for (const [lang, href] of [['en', '/articles/'], ['ar', '/ar/articles/'], ['x-default', '/articles/']]) {
      assert.ok(read(file).includes(`<link rel="alternate" hreflang="${lang}" href="https://medjay.pro${href}">`), `${file} ${lang}`);
      assert.ok(block.includes(`hreflang="${lang}" href="https://medjay.pro${href}"`), `sitemap ${loc} ${lang}`);
    }
  }
});

test('Arabic menu: مقالات points to /ar/articles/ on every Arabic page', () => {
  let n = 0;
  const walk = (dir) => {
    for (const d of readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true })) if (d.isDirectory()) walk(`${dir}${d.name}/`);
    if (!existsSync(new URL(`../${dir}index.html`, import.meta.url))) return;
    const h = read(`${dir}index.html`);
    assert.ok(h.includes('<li><a href="/ar/articles/">مقالات</a></li>'), dir);
    assert.ok(!h.includes('<a href="/articles/">مقالات'), dir);
    n++;
  };
  walk('ar/');
  assert.equal(n, 139);
});

// ---- /ar/articles/how-to-get-your-first-customer/ (26 Dec 2026) ----
test('first-customer article: exists, title, hreflang pair, linked from /ar/articles/ and /ar/founders/', async () => {
  const file = `ar/articles/${FIRST_CUSTOMER}/index.html`;
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)));
  const h = read(file);
  assert.ok(h.includes('<title>إزاي تجيب أول عميل لمشروعك: خطة للمؤسسين | MEDJAY</title>'));
  const xml = await (await sitemap({ env: {} })).text();
  const block = xml.split('<url>').find((u) => u.includes(`<loc>https://medjay.pro/ar/articles/${FIRST_CUSTOMER}/</loc>`));
  for (const [lang, href] of [['en', `/articles/${FIRST_CUSTOMER}/`], ['ar', `/ar/articles/${FIRST_CUSTOMER}/`], ['x-default', `/articles/${FIRST_CUSTOMER}/`]]) {
    assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="https://medjay.pro${href}">`), lang);
    assert.ok(block.includes(`hreflang="${lang}" href="https://medjay.pro${href}"`), `sitemap ${lang}`);
  }
  assert.ok(read('functions/articles/[slug].js').includes(`'${FIRST_CUSTOMER}'`), 'English renderer knows the Arabic twin');
  for (const f of ['ar/articles/index.html', 'ar/founders/index.html']) {
    assert.ok(read(f).includes(`<a class="article-card" href="/ar/articles/${FIRST_CUSTOMER}/">`), f);
  }
  const related = h.slice(h.indexOf('<section id="related"'), h.indexOf('<section id="comments"'));
  assert.deepEqual([...related.matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]),
    [`/ar/articles/${FOUNDER_LED}/`, '/ar/founders/first-customer/', '/ar/founders/', '/ar/articles/the-most-dangerous-words-in-sales/']);
});

test('/ar/founders/: the static article cards stay when D1 has no founder articles', async () => {
  const none = { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) };
  const ASSETS = { fetch: async () => new Response(read('ar/founders/index.html')) };
  const html = await (await arFounders({ request: new Request('https://medjay.pro/ar/founders/'), env: { DB: none, ASSETS } })).text();
  assert.ok(html.includes('<div id="founder-articles">'), 'section visible');
  for (const slug of FOUNDER_ARTICLES) assert.ok(html.includes(`<a class="article-card" href="/ar/articles/${slug}/">`), slug);
});

// ---- /ar/articles/founder-led-sales-sell-before-you-hire/ (26 Dec 2026) ----
test('founder-led-sales article: exists, title, hreflang pair, first card on /ar/articles/ (founders group) and /ar/founders/', async () => {
  const file = `ar/articles/${FOUNDER_LED}/index.html`;
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)));
  const h = read(file);
  assert.ok(h.includes('<title>البيع بقيادة المؤسس: ليه تبيع بنفسك قبل ما توظف | MEDJAY</title>'));
  const xml = await (await sitemap({ env: {} })).text();
  const block = xml.split('<url>').find((u) => u.includes(`<loc>https://medjay.pro/ar/articles/${FOUNDER_LED}/</loc>`));
  for (const [lang, href] of [['en', `/articles/${FOUNDER_LED}/`], ['ar', `/ar/articles/${FOUNDER_LED}/`], ['x-default', `/articles/${FOUNDER_LED}/`]]) {
    assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="https://medjay.pro${href}">`), lang);
    assert.ok(block.includes(`hreflang="${lang}" href="https://medjay.pro${href}"`), `sitemap ${lang}`);
  }
  assert.ok(read('functions/articles/[slug].js').includes(`'${FOUNDER_LED}'`), 'English renderer knows the Arabic twin');
  for (const [f, start] of [['ar/articles/index.html', '<section id="founders"'], ['ar/founders/index.html', 'id="founder-articles-grid"']]) {
    const page = read(f);
    const cards = [...page.slice(page.indexOf(start)).matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(cards.slice(0, 2), [`/ar/articles/${FOUNDER_LED}/`, `/ar/articles/${FIRST_CUSTOMER}/`], f);
  }
  const related = h.slice(h.indexOf('<section id="related"'), h.indexOf('<section id="comments"'));
  assert.deepEqual([...related.matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]),
    [`/ar/articles/${FIRST_CUSTOMER}/`, '/ar/founders/first-customer/', '/ar/workshops/leading-sales-team/']);
});

test('founder-led-sales article: headings and in-text links', () => {
  const h = read(`ar/articles/${FOUNDER_LED}/index.html`);
  const body = h.slice(h.indexOf('<div class="article-body'), h.indexOf('<section id="related"'));
  assert.equal([...body.matchAll(/<h2>/g)].length, 10);
  assert.deepEqual([...body.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), [
    [`/ar/articles/${FIRST_CUSTOMER}/`, 'مقالة إزاي تجيب أول عميل لمشروعك'],
    ['/ar/workshops/leading-sales-team/', 'تدريب مندوبين المبيعات الجداد وقيادة فريق المبيعات'],
    ['/ar/founders/first-customer/', 'كورس First Customer المجاني'],
    ['/ar/founders/', 'صفحة المؤسسين'],
  ]);
  assert.ok(!/\*\*|\]\(|## /.test(body), 'no Markdown left');
});

// ---- /ar/articles/real-estate-objection-handling/ (27 Dec 2026) ----
test('objection-handling article: exists, title, hreflang pair, right after the Ras Al Khaimah article in the real-estate group, linked from both US license articles', async () => {
  const file = `ar/articles/${OBJECTIONS}/index.html`;
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)));
  const h = read(file);
  assert.ok(h.includes('<title>التعامل مع اعتراضات العملاء في العقارات: دليل الوسيط | MEDJAY</title>'));
  assert.ok(h.includes('"datePublished": "2026-12-27"'));
  const crumbs = h.slice(h.indexOf('"BreadcrumbList"'), h.indexOf('</script>', h.indexOf('"BreadcrumbList"')));
  assert.ok(crumbs.includes('"name": "التعامل مع اعتراضات العملاء في العقارات: دليل الوسيط"'), 'breadcrumb names this article');
  const xml = await (await sitemap({ env: {} })).text();
  const block = xml.split('<url>').find((u) => u.includes(`<loc>https://medjay.pro/ar/articles/${OBJECTIONS}/</loc>`));
  for (const [lang, href] of [['en', `/articles/${OBJECTIONS}/`], ['ar', `/ar/articles/${OBJECTIONS}/`], ['x-default', `/articles/${OBJECTIONS}/`]]) {
    assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="https://medjay.pro${href}">`), lang);
    assert.ok(block.includes(`hreflang="${lang}" href="https://medjay.pro${href}"`), `sitemap ${lang}`);
  }
  assert.ok(read('functions/articles/[slug].js').includes(`'${OBJECTIONS}'`), 'English renderer knows the Arabic twin');
  const cardsFrom = (f, start) => {
    const p = read(f);
    const at = p.indexOf(start);
    return [...p.slice(at, p.indexOf('</section>', at)).matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]);
  };
  assert.equal(cardsFrom('ar/articles/index.html', '<section id="real-estate"')[1], `/ar/articles/${OBJECTIONS}/`);
  for (const slug of ['what-happens-after-you-get-your-real-estate-license', 'real-estate-sales-training-usa-after-license']) {
    assert.ok(cardsFrom(`ar/articles/${slug}/index.html`, '<section id="related"').includes(`/ar/articles/${OBJECTIONS}/`), slug);
  }
  assert.deepEqual(cardsFrom(file, '<section id="related"'),
    ['/ar/articles/real-estate-sales-training-dubai-after-rera/', '/ar/workshops/objection-handling-art/', '/ar/programs/uae-real-estate/']);
});

test('objection-handling article: headings and in-text links', () => {
  const h = read(`ar/articles/${OBJECTIONS}/index.html`);
  const body = h.slice(h.indexOf('<div class="article-body'), h.indexOf('<section id="related"'));
  assert.equal([...body.matchAll(/<h2>/g)].length, 9);
  assert.deepEqual([...body.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), [
    ['/ar/articles/what-happens-after-you-get-your-real-estate-license/', 'إيه اللي بيحصل بعد رخصة الوساطة العقارية'],
    ['/ar/articles/real-estate-sales-training-usa-after-license/', 'تدريب الوكيل العقاري الجديد بعد الرخصة'],
    ['/programs/usa-real-estate/', 'MEDJAY Elite Training: نسخة التعلم الذاتي لأمريكا'],
    ['/ar/programs/uae-real-estate/', 'نسخة التعلم الذاتي للإمارات'],
    ['/ar/workshops/objection-handling-art/', 'التعامل مع الاعتراضات بـ A.R.T.'],
  ]);
  assert.ok(!/\*\*|\]\(|## /.test(body), 'no Markdown left');
});

// ---- /ar/articles/how-to-sell-to-contractors/ (27 Dec 2026) ----
test('contractors article: exists, title, description, hreflang pair, first card in the sales psychology group, Related block', async () => {
  const file = `ar/articles/${CONTRACTORS}/index.html`;
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)));
  const h = read(file);
  const title = 'البيع للمقاولين: دليل فرق المبيعات في شركات التوزيع';
  assert.ok(h.includes(`<title>${title} | MEDJAY</title>`));
  assert.ok(h.includes('<meta name="description" content="البيع للمقاولين: إزاي تبيع للمقاول لو شغال في شركة توزيع أو إيجار معدات، تسأله إيه، وترد إزاي لما يقول السعر غالي، وتكسبه عميل دايم.">'));
  assert.ok(h.includes('"datePublished": "2026-12-27"'));
  const crumbs = h.slice(h.indexOf('"BreadcrumbList"'), h.indexOf('</script>', h.indexOf('"BreadcrumbList"')));
  assert.ok(crumbs.includes(`"name": "${title}"`), 'breadcrumb names this article');
  const xml = await (await sitemap({ env: {} })).text();
  const block = xml.split('<url>').find((u) => u.includes(`<loc>https://medjay.pro/ar/articles/${CONTRACTORS}/</loc>`));
  for (const [lang, href] of [['en', `/articles/${CONTRACTORS}/`], ['ar', `/ar/articles/${CONTRACTORS}/`], ['x-default', `/articles/${CONTRACTORS}/`]]) {
    assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="https://medjay.pro${href}">`), lang);
    assert.ok(block.includes(`hreflang="${lang}" href="https://medjay.pro${href}"`), `sitemap ${lang}`);
  }
  assert.ok(read('functions/articles/[slug].js').includes(`'${CONTRACTORS}'`), 'English renderer knows the Arabic twin');
  const cardsFrom = (f, start) => {
    const p = read(f);
    const at = p.indexOf(start);
    return [...p.slice(at, p.indexOf('</section>', at)).matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]);
  };
  assert.equal(cardsFrom('ar/articles/index.html', '<section id="sales-psychology"')[0], `/ar/articles/${CONTRACTORS}/`);
  assert.deepEqual(cardsFrom(file, '<section id="related"'),
    ['/ar/programs/selling-to-contractors/', '/ar/courses/counter-sales-essentials/', `/ar/articles/${OBJECTIONS}/`]);
});

test('contractors article: headings and in-text links', () => {
  const h = read(`ar/articles/${CONTRACTORS}/index.html`);
  const body = h.slice(h.indexOf('<div class="article-body'), h.indexOf('<section id="related"'));
  assert.equal([...body.matchAll(/<h2>/g)].length, 11);
  assert.deepEqual([...body.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), [
    ['/ar/programs/selling-to-contractors/', 'البيع للمقاولين'],
    ['/ar/courses/counter-sales-essentials/', 'Counter Sales Essentials'],
    ['/ar/courses/b2b-sales-essentials/', 'B2B Sales Essentials'],
    ['/ar/articles/real-estate-objection-handling/', 'التعامل مع اعتراضات العملاء في العقارات'],
    ['/ar/workshops/objection-handling-art/', 'التعامل مع الاعتراضات بـ A.R.T.'],
  ]);
  assert.ok(!/\*\*|\]\(|## /.test(body), 'no Markdown left');
});

// ---- /ar/articles/real-estate-training-ras-al-khaimah/ (27 Dec 2026) ----
test('Ras Al Khaimah article: exists, title, description, hreflang pair, first card in the real-estate group, Related block', async () => {
  const file = `ar/articles/${RAK}/index.html`;
  assert.ok(existsSync(new URL(`../${file}`, import.meta.url)));
  const h = read(file);
  const title = 'تدريب الوسطاء العقاريين في رأس الخيمة: دليل البروكر';
  assert.ok(h.includes(`<title>${title} | MEDJAY</title>`));
  assert.ok(h.includes('<meta name="description" content="تدريب الوسطاء العقاريين في رأس الخيمة: إيه اللي البروكر محتاجه بعد الرخصة، والمهارات اللي بتكسب العملاء، ودراسة ذاتية ولا برنامج جوه الشركة.">'));
  assert.ok(h.includes('"datePublished": "2026-12-27"'));
  const crumbs = h.slice(h.indexOf('"BreadcrumbList"'), h.indexOf('</script>', h.indexOf('"BreadcrumbList"')));
  assert.ok(crumbs.includes(`"name": "${title}"`), 'breadcrumb names this article');
  const xml = await (await sitemap({ env: {} })).text();
  const block = xml.split('<url>').find((u) => u.includes(`<loc>https://medjay.pro/ar/articles/${RAK}/</loc>`));
  for (const [lang, href] of [['en', `/articles/${RAK}/`], ['ar', `/ar/articles/${RAK}/`], ['x-default', `/articles/${RAK}/`]]) {
    assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="https://medjay.pro${href}">`), lang);
    assert.ok(block.includes(`hreflang="${lang}" href="https://medjay.pro${href}"`), `sitemap ${lang}`);
  }
  assert.ok(read('functions/articles/[slug].js').includes(`'${RAK}'`), 'English renderer knows the Arabic twin');
  const cardsFrom = (f, start) => {
    const p = read(f);
    const at = p.indexOf(start);
    return [...p.slice(at, p.indexOf('</section>', at)).matchAll(/class="article-card" href="([^"]+)"/g)].map((m) => m[1]);
  };
  assert.equal(cardsFrom('ar/articles/index.html', '<section id="real-estate"')[0], `/ar/articles/${RAK}/`);
  assert.deepEqual(cardsFrom(file, '<section id="related"'),
    ['/ar/programs/rak-real-estate-enterprise/', '/ar/articles/sales-training-real-estate-brokers-uae-buyers-guide/', '/ar/programs/uae-real-estate/']);
});

test('Ras Al Khaimah article: headings and in-text links', () => {
  const h = read(`ar/articles/${RAK}/index.html`);
  const body = h.slice(h.indexOf('<div class="article-body'), h.indexOf('<section id="related"'));
  assert.equal([...body.matchAll(/<h2>/g)].length, 11);
  assert.deepEqual([...body.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), [
    ['/ar/programs/uae-real-estate/', 'نسخة الدراسة الذاتية للإمارات'],
    ['/ar/programs/rak-real-estate-enterprise/', 'برنامج Enterprise Brokerage Program: RAK Edition'],
    ['/ar/articles/sales-training-real-estate-brokers-uae-buyers-guide/', 'دليل المشتري لتدريب الوسطاء العقاريين في الإمارات'],
    ['/ar/programs/rak-real-estate-enterprise/', 'برنامج RAK Edition'],
    ['/ar/programs/uae-real-estate-enterprise/', 'نسخة الإمارات للشركات'],
    ['/ar/programs/uae-real-estate/', 'نسخة الدراسة الذاتية للإمارات'],
    ['/ar/articles/sales-training-real-estate-brokers-uae-buyers-guide/', 'دليل المشتري في الإمارات'],
    ['/ar/articles/real-estate-objection-handling/', 'التعامل مع اعتراضات العملاء في العقارات'],
  ]);
  assert.ok(!/\*\*|\]\(|## /.test(body), 'no Markdown left');
});
