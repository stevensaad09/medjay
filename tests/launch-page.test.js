// Static checks for the UAE launch page close-out (Phase 1 SEO plan, Task 4,
// Option B, decided 1 Dec 2026; executed 6 Dec 2026, the day after the
// Etihad55 offer ended): the page stays reachable by direct URL but is
// noindexed, delinked and out of the sitemap, and its JSON-LD no longer
// carries the expired 55%-off prices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';

const ROOT = new URL('..', import.meta.url).pathname;
const PAGE = 'programs/uae-launch/index.html';
const PAGE_URL = 'https://medjay.pro/programs/uae-launch/';
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n === '.git') continue;
    const p = join(dir, n);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

const jsonLd = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);

test('launch page still exists and is reachable by direct URL (not deleted)', () => {
  assert.ok(existsSync(join(ROOT, PAGE)), 'page file must still exist');
  const h = read(PAGE);
  assert.ok(h.includes(`<link rel="canonical" href="${PAGE_URL}">`));
  assert.ok(h.includes(`<meta property="og:url" content="${PAGE_URL}">`));
});

test('launch page carries a robots noindex directive', () => {
  const h = read(PAGE);
  assert.match(h, /<meta name="robots" content="[^"]*noindex[^"]*">/);
});

test('no internal link to the launch page anywhere except the page itself', () => {
  const hits = walk(ROOT)
    .map((p) => p.slice(ROOT.length).replace(/\\/g, '/').replace(/^\//, ''))
    .filter((p) => /\.(html|js|json|md|xml|webmanifest)$/.test(p))
    .filter((p) => !p.startsWith('tests/') && p !== PAGE && p !== '_redirects')
    .filter((p) => read(p).includes('uae-launch'));
  assert.deepEqual(hits, []);
  // _redirects must not send anything to the launch page either.
  assert.ok(!read('_redirects').includes('uae-launch'));
});

test('sitemap does not list the launch page', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  assert.ok(!xml.includes('uae-launch'), 'launch page must stay out of sitemap.xml');
});

test('launch page JSON-LD parses and carries no expired offer prices', () => {
  const h = read(PAGE);
  const blocks = jsonLd(h);
  assert.ok(blocks.length >= 1);
  const graph = JSON.parse(blocks[0])['@graph'];
  assert.ok(Array.isArray(graph));
  assert.ok(!graph.some((n) => n['@type'] === 'Offer'), 'no Offer node on the launch page');
  assert.ok(!/268\.65|223\.65|priceValidUntil|Etihad55/.test(blocks.join('')), 'no expired discount price in JSON-LD');
  // The two courses are still described, pointing at their canonical pages.
  const courses = graph.filter((n) => n['@type'] === 'Course');
  assert.equal(courses.length, 2);
  assert.deepEqual(courses.map((c) => c.url).sort(), [
    'https://medjay.pro/programs/uae-beginner-kit-video/',
    'https://medjay.pro/programs/uae-real-estate-video/',
  ]);
});
