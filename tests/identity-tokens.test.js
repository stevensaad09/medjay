// Oxblood / ivory / deep antique gold identity (Steven, 15 Dec 2026).
// assets/tokens.css is the ONE colour file for the whole site: every
// English and Arabic page and Function template links it, none defines a
// palette variable of its own, and no retired navy/gold literal survives.
// The Arabic site joined on 16 Dec 2026 (Steven); its page-level checks
// live in tests/arabic-pages.test.js, the site-wide guard is here.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = dir ? `${dir}/${name}` : name;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const ALL = walk('');
const isArabic = (p) => p.startsWith('ar/') || p.startsWith('functions/ar/');
const EN_HTML = ALL.filter((p) => p.endsWith('.html') && !isArabic(p));
const AR_HTML = ALL.filter((p) => p.endsWith('.html') && p.startsWith('ar/'));
const AR_CODE = ALL.filter((p) => /\.(js|mjs)$/.test(p) && p.startsWith('functions/ar/'));
const EN_CODE = ALL.filter((p) => /\.(js|mjs)$/.test(p) && !isArabic(p) && !p.startsWith('tests/'));
const TEMPLATES = ['functions/_lib/site.js', 'functions/articles/[slug].js', 'functions/api/course-lead.js', 'functions/api/rate-cv.js', 'tools/og-images.mjs'];
const TOKENS_LINK = '<link rel="stylesheet" href="/assets/tokens.css">';

const OLD = /#(0a1428|101d34|16233d|c9a24b|e8c572|f7f4ec|b7bccb|d2aa5c|e3c478|14100a|16264a)\b|rgba\(\s*(10\s*,\s*20\s*,\s*40|201\s*,\s*162\s*,\s*75|232\s*,\s*197\s*,\s*114|247\s*,\s*244\s*,\s*236|210\s*,\s*170\s*,\s*92|5\s*,\s*10\s*,\s*24)\s*,/i;
// Palette custom properties: legacy names and the role/brand names that
// only tokens.css may define.
const PALETTE_DEF = /--(navy(-2|-3)?|white(-dim)?|gold(-bright)?|sand|line|bg(-2|-3|-rgb)?|ink(-dim|-soft|-rgb)?|accent(-bright|-fill|-fill-hover|-rgb|-bright-rgb)?|on-fill|sand-fill|focus-ring|mj-[a-z0-9-]+)\s*:/;

test('tokens.css holds the locked palette, the foil and the shared utilities', () => {
  const t = read('assets/tokens.css');
  for (const hex of ['#4A1218', '#F2ECE0', '#C49A4A', '#D9B36A', '#946A2A', '#7A5520']) assert.ok(t.includes(hex), hex);
  assert.ok(t.includes('linear-gradient(135deg, #EAD08A 0%, #C49A4A 30%, #946A2A 55%, #D9B36A 78%, #F0DCA0 100%)'), 'deep antique foil');
  for (const sel of ['.btn-primary', '.mj-btn-foil', '.mj-label', '.mj-foil-text', '[data-theme="light"]', '@media (forced-colors: active)']) assert.ok(t.includes(sel), sel);
  assert.ok(!/brightness\(\s*0?\.9/.test(t), 'buttons never darken');
  assert.ok(!OLD.test(t), 'no retired navy/gold literal');
});

test('every English page and Function template links tokens.css before its own <style>', () => {
  for (const p of [...EN_HTML, ...TEMPLATES]) {
    const s = read(p);
    const link = s.indexOf(TOKENS_LINK);
    assert.ok(link > -1, `${p}: links tokens.css`);
    const style = s.indexOf('<style');
    if (style > -1) assert.ok(link < style, `${p}: tokens.css comes before the inline <style>`);
  }
});

test('no English or Arabic file defines a palette variable or keeps a retired navy/gold colour', () => {
  for (const p of [...EN_HTML, ...EN_CODE, ...AR_HTML, ...AR_CODE, 'assets/arabic.css', 'site.webmanifest']) {
    const s = read(p);
    const def = s.match(PALETTE_DEF);
    assert.ok(!def, `${p}: defines ${def && def[0]} (palette lives in assets/tokens.css only)`);
    const old = s.match(OLD);
    assert.ok(!old, `${p}: retired colour ${old && old[0]}`);
  }
});

test('theme-color and manifest use oxblood', () => {
  const m = JSON.parse(read('site.webmanifest'));
  assert.equal(m.theme_color, '#4A1218');
  assert.equal(m.background_color, '#4A1218');
  for (const p of [...EN_HTML, ...AR_HTML, 'functions/_lib/site.js', 'functions/articles/[slug].js']) {
    const tc = read(p).match(/<meta name="theme-color" content="([^"]+)">/);
    if (tc) assert.equal(tc[1], '#4A1218', p);
  }
  for (const p of AR_HTML) assert.ok(/<meta name="theme-color" content="#4A1218">/.test(read(p)), `${p}: theme-color`);
});

test('reading pages are ivory-first, selling pages dark-first', () => {
  const light = (p) => p === 'courses/index.html' || /^courses\/[a-z0-9-]+-essentials\//.test(p) || p.startsWith('hospitality-courses/')
    || p.startsWith('job-seekers/') || p.startsWith('articles/') || p.startsWith('founders/');
  for (const p of EN_HTML) {
    const isLight = /<html lang="en" data-theme="light">/.test(read(p));
    assert.equal(isLight, light(p), `${p}: ${light(p) ? 'ivory-first' : 'dark-first'}`);
  }
  assert.ok(read('functions/articles/[slug].js').includes('<html lang="en" data-theme="light">'), 'articles are ivory-first');
  assert.ok(!read('functions/_lib/site.js').includes('data-theme="light"'), 'exam/certificate/verify stay dark');
});

test('every page uses the new mark; the old navy-era mark is referenced nowhere', () => {
  for (const p of [...EN_HTML, ...AR_HTML, ...TEMPLATES, 'functions/certificate/[number].js', 'assets/arabic.css']) {
    assert.ok(!read(p).includes('medjay-mark-nav.png'), `${p}: new mark`);
  }
  for (const p of AR_HTML) {
    const s = read(p);
    assert.ok(s.includes('/assets/medjay-mark.png'), `${p}: Arabic uses the new mark`);
  }
});

test('every Arabic page links tokens.css before its own <style>', () => {
  assert.ok(AR_HTML.length >= 111, `all Arabic pages found (${AR_HTML.length})`); // 112 - 3 Arabic USA + 2 Egypt (21 Dec 2026)
  for (const p of AR_HTML) {
    const s = read(p);
    const link = s.indexOf(TOKENS_LINK);
    assert.ok(link > -1, `${relative(ROOT, join(ROOT, p))}: links tokens.css`);
    const style = s.indexOf('<style');
    if (style > -1) assert.ok(link < style, `${p}: tokens.css comes before the inline <style>`);
  }
});

test('Arabic reading pages are ivory-first, selling pages dark-first', () => {
  const light = (p) => /^ar\/courses\/[a-z0-9-]+-essentials\//.test(p)
    || p.startsWith('ar/job-seekers/') || p.startsWith('ar/articles/') || p.startsWith('ar/founders/');
  for (const p of AR_HTML) {
    const isLight = /<html lang="ar" dir="rtl" data-theme="light">/.test(read(p));
    assert.equal(isLight, light(p), `${p}: ${light(p) ? 'ivory-first' : 'dark-first'}`);
  }
});

test('emails use flat colours only (no gradient text)', () => {
  for (const p of ['functions/_lib/cv-rater.js', 'functions/api/exam/claim.js']) {
    const s = read(p);
    assert.ok(!/gradient|background-clip/i.test(s), `${p}: flat colours`);
  }
  assert.ok(read('functions/api/exam/claim.js').includes('color:#4A1218'), 'certificate email text is oxblood');
});
