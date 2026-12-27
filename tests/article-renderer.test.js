// English article renderer: headings, link labels, trailing slashes and
// the "Keep reading" list. Data shapes mirror the live articles.
// Run from the repo root:
//   node --import ./tests/json-hook.js --test 'tests/*.test.js'
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { onRequestGet as articlePage } from '../functions/articles/[slug].js';
import { renderArticleContent as render, keepReadingFor, stripMarkdown } from '../functions/_lib/articles.js';

test('headings: "## " blocks become h2, with text under the line kept as a paragraph', () => {
  assert.equal(render('## The gap & the fix'), '<h2>The gap &amp; the fix</h2>');
  assert.equal(render('## **Bold one**'), '<h2>Bold one</h2>');
  assert.match(render('## Title\nText below'), /^<h2>Title<\/h2>\s*<p>Text below<\/p>$/);
  assert.equal(render('##no space'), '<p>##no space</p>');
});

test('headings: one short fully bold line becomes h2, without its final period', () => {
  assert.equal(render('**Step 1: Join a licensed brokerage.**'), '<h2>Step 1: Join a licensed brokerage</h2>');
  assert.equal(render('**Learn the numbers**'), '<h2>Learn the numbers</h2>');
  assert.equal(render(`**${'a'.repeat(90)}**`), `<h2>${'a'.repeat(90)}</h2>`);
});

test('headings: long, quoted, partly bold, multi-line and template lines stay paragraphs', () => {
  for (const s of [
    `**${'a'.repeat(91)}**`,
    '**"Hello, welcome."**',
    '**“Hello”**',
    '**In short:** look for a method.',
    '**One** and **two**',
    '**S** — Specific\n**M** — Measurable\n**T** — Time-bound',
    '**Do I get a certificate?**\nNot with these editions.',
    '**[Job title you want] | [your strongest proof]**',
  ]) assert.match(render(s), /^<p>[\s\S]*<\/p>$/, s);
});

test('a first paragraph that repeats the title is not rendered; the same text later is', () => {
  const title = "A Buyer's Guide";
  for (const first of ["**A Buyer's Guide**", "A Buyer's Guide", '**A Buyer’s Guide.**', "## A Buyer's Guide"]) {
    assert.equal(render(`${first}\n\nBody`, { title }), '<p>Body</p>', first);
  }
  assert.equal(render(`Body\n\n${title}`, { title }), '<p>Body</p>\n      <p>A Buyer&#39;s Guide</p>');
});

test('links: medjay.pro/... without a scheme, readable labels, trailing slashes', () => {
  const titles = { 'first-day': 'Your First Day: Do & Don\'t' };
  assert.equal(render('Start: medjay.pro/courses/'), '<p>Start: <a href="https://medjay.pro/courses/">MEDJAY free courses</a></p>');
  assert.equal(render('See medjay.pro/articles/first-day — ok', { titles }), '<p>See <a href="https://medjay.pro/articles/first-day/">Your First Day: Do &amp; Don&#39;t</a> — ok</p>');
  assert.equal(render('https://medjay.pro/articles/first-day. Next', { titles }), '<p><a href="https://medjay.pro/articles/first-day/">Your First Day: Do &amp; Don&#39;t</a>. Next</p>');
  assert.equal(render('medjay.pro/articles/unknown'), '<p><a href="https://medjay.pro/articles/unknown/">medjay.pro/articles/unknown</a></p>');
  assert.equal(render('[https://medjay.pro/courses](https://medjay.pro/courses)'), '<p><a href="https://medjay.pro/courses/">MEDJAY free courses</a></p>');
  assert.equal(render('[Free **now**](/courses?a=1&b=2#x)'), '<p><a href="/courses/?a=1&amp;b=2#x">Free <strong>now</strong></a></p>');
  assert.equal(render('**https://medjay.pro/courses/**'), '<h2><a href="https://medjay.pro/courses/">MEDJAY free courses</a></h2>');
  assert.equal(render('[PDF](/files/a.pdf)'), '<p><a href="/files/a.pdf">PDF</a></p>');
  assert.equal(render('"https://medjay.pro/courses/"'), '<p>&quot;<a href="https://medjay.pro/courses/">MEDJAY free courses</a>&quot;</p>');
});

test('links: e-mail addresses, the bare domain and other sites are left alone', () => {
  for (const s of ['Steven@medjay.pro and', 'verifiable on medjay.pro. The', 'notmedjay.pro/courses/']) assert.ok(!render(s).includes('<a '), s);
  assert.ok(render('https://medjay.pro.evil.com/courses').includes('href="https://medjay.pro.evil.com/courses" rel="noopener"'));
  assert.ok(render('https://example.com/a').includes('<a href="https://example.com/a" rel="noopener" target="_blank">https://example.com/a</a>'));
});

test('stripMarkdown drops "## " markers', () => {
  assert.equal(stripMarkdown('## Head\n\nText'), 'Head Text');
});

const ALL = [
  'how-to-write-a-cv-that-gets-interviews-uae', 'job-application-emails-that-get-replies', 'fix-your-linkedin-profile-before-you-apply',
  'first-day-at-work-what-to-do', 'first-week-at-work-how-to-settle-in', 'first-month-at-work-how-to-prove-yourself',
  'real-estate-sales-training-usa-after-license', 'what-happens-after-you-get-your-real-estate-license',
  'sales-training-real-estate-brokers-uae-buyers-guide', 'real-estate-sales-training-dubai-after-rera',
  'how-to-become-a-real-estate-agent-in-dubai', 'the-most-dangerous-words-in-sales',
];
const OBJECTIONS = 'real-estate-objection-handling';
const CONTRACTORS = 'how-to-sell-to-contractors';
const RAK = 'real-estate-training-ras-al-khaimah';
const BUYERS_GUIDE = 'sales-training-real-estate-brokers-uae-buyers-guide';
const US_LICENSE = ['what-happens-after-you-get-your-real-estate-license', 'real-estate-sales-training-usa-after-license'];
const TITLES = Object.fromEntries([...ALL, OBJECTIONS, CONTRACTORS, RAK].map((s) => [s, `Title of ${s}`]));

test('Keep reading: every mapped article has labelled links to pages that exist', () => {
  for (const slug of [...ALL, OBJECTIONS, CONTRACTORS, RAK]) {
    const items = keepReadingFor(slug, '', TITLES);
    assert.equal(items.length, { 'first-day-at-work-what-to-do': 3, [US_LICENSE[0]]: 3, [US_LICENSE[1]]: 3, 'the-most-dangerous-words-in-sales': 1, [OBJECTIONS]: 1, [CONTRACTORS]: 3, [RAK]: 3, [BUYERS_GUIDE]: 3 }[slug] || 2, slug);
    for (const { href, label } of items) {
      assert.ok(label && href.endsWith('/'), href);
      const m = href.match(/^\/articles\/(.+)\/$/);
      assert.ok(m ? m[1] in TITLES : existsSync(new URL(`..${href}index.html`, import.meta.url)), href);
    }
  }
  assert.deepEqual(keepReadingFor('batman-or-superman', '', TITLES), []);
  assert.deepEqual(keepReadingFor('constructor', '', TITLES), []);
});

test('Keep reading: both US license articles link the objection handling article, only once it is published', () => {
  const { [OBJECTIONS]: _, ...unpublished } = TITLES;
  for (const slug of US_LICENSE) {
    const has = (titles) => keepReadingFor(slug, '', titles).some((i) => i.href === `/articles/${OBJECTIONS}/`);
    assert.ok(has(TITLES), slug);
    assert.ok(!has(unpublished), `${slug}: hidden while unpublished`);
  }
});

test('Keep reading: contractors and objection handling articles link each other, only once published', () => {
  assert.deepEqual(keepReadingFor(CONTRACTORS, '', TITLES), [
    { href: '/programs/selling-to-contractors/', label: 'Selling to Contractors: Sales Training' },
    { href: '/courses/counter-sales-essentials/', label: 'Counter Sales Essentials: Free 5-Day Course' },
    { href: `/articles/${OBJECTIONS}/`, label: TITLES[OBJECTIONS] },
  ]);
  assert.deepEqual(keepReadingFor(OBJECTIONS, '', TITLES).map((i) => i.href), [`/articles/${CONTRACTORS}/`]);
  assert.deepEqual(keepReadingFor(OBJECTIONS, '', {}), [], 'hidden while unpublished');
});

test('Keep reading: Ras Al Khaimah article has its 3 links; the buyers guide links back, only once published', () => {
  assert.deepEqual(keepReadingFor(RAK, '', TITLES), [
    { href: '/programs/rak-real-estate-enterprise/', label: 'Real Estate Brokerage Training Program (Ras Al Khaimah)' },
    { href: `/articles/${BUYERS_GUIDE}/`, label: TITLES[BUYERS_GUIDE] },
    { href: '/articles/real-estate-sales-training-dubai-after-rera/', label: TITLES['real-estate-sales-training-dubai-after-rera'] },
  ]);
  const { [RAK]: _, ...unpublished } = TITLES;
  const has = (titles) => keepReadingFor(BUYERS_GUIDE, '', titles).some((i) => i.href === `/articles/${RAK}/`);
  assert.ok(has(TITLES));
  assert.ok(!has(unpublished), 'hidden while unpublished');
});

test('Keep reading: skips links already shown and unpublished articles', () => {
  const shown = '<a href="https://medjay.pro/job-seekers/first-90-days/">x</a>';
  assert.deepEqual(keepReadingFor('first-week-at-work-how-to-settle-in', shown, TITLES).map((i) => i.href), ['/articles/first-day-at-work-what-to-do/']);
  assert.deepEqual(keepReadingFor('first-week-at-work-how-to-settle-in', shown, {}), []);
});

test('article page: title not repeated, Keep reading sits between body and Related; page survives a failed titles query', async () => {
  const article = { id: 1, slug: ALL[0], title: 'CV Guide', content: '**CV Guide**\n\n**Start here**\n\nText', excerpt: 'E', audience: 'job-seekers', created_at: '2026-12-01 09:00:00', updated_at: null };
  const page = async (failTitles) => {
    const stmt = (sql) => ({
      bind: () => stmt(sql),
      first: async () => article,
      all: async () => {
        if (failTitles && sql.startsWith('SELECT slug, title FROM')) throw new Error('D1');
        return { results: [] };
      },
    });
    const res = await articlePage({ request: new Request(`https://medjay.pro/articles/${ALL[0]}/`), env: { DB: { prepare: stmt } }, params: { slug: ALL[0] } });
    assert.equal(res.status, 200);
    return res.text();
  };
  const html = await page(false);
  assert.match(html, /<div class="article-body">\s*<h2>Start here<\/h2>/, 'and no .reveal: long bodies would stay hidden on phones');
  const nav = html.match(/<nav class="keep-reading[\s\S]*?<\/nav>/);
  assert.ok(nav[0].includes('<a href="/job-seekers/rate-your-cv/">Rate your CV for free</a>'));
  assert.ok(!nav[0].includes('first-job'), 'already in the Related block');
  assert.ok(html.indexOf('class="article-body') < nav.index && nav.index < html.indexOf('<section id="related"'));
  assert.ok((await page(true)).includes('Rate your CV for free'));
});
