// SEO build for the static pages. The site itself has no build step
// (Cloudflare Pages serves the repo as is), so this script rewrites the
// committed HTML in place and is safe to run again: a second run
// changes nothing.
//
//   node tools/seo-build.mjs          rewrite pages
//   node tools/seo-build.mjs --check  report pages that are out of date, exit 1
//
// What it does, page by page, from the page's own data (title, meta
// description, canonical, footer links, day pages, price tables):
//   - JSON-LD: Organization and Person (sameAs from the site's footer
//     social links), BreadcrumbList on every inner page, Course on every
//     free course landing page (free Level 1 courses, First Customer,
//     First Job) and on every paid program page, Article on the Arabic
//     article pages, ProfilePage on /info/stevensaad/.
//   - Open Graph / Twitter images: the 1200x630 image for the page's
//     section (functions/_lib/og.js), with width, height and alt.
//   - functions/_data/site-seo.json: the same Organization/Person
//     sameAs lists and the Arabic article titles, for the Functions that
//     render article pages and article lists at request time.
// Every JSON-LD block is parsed back with JSON.parse before it is
// written, so a page can never ship invalid JSON-LD.

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ogFor } from '../functions/_lib/og.js';

const ROOT = process.cwd();
const ORIGIN = 'https://medjay.pro';
const ORG_ID = `${ORIGIN}/#organization`;
const FOUNDER_ID = `${ORIGIN}/#founder`;
const CHECK = process.argv.includes('--check');

// Steven's personal site is not linked from any page yet; it is added to
// the Person's sameAs on request.
const PERSON_EXTRA_SAME_AS = ['https://stevensaad.com/'];
const READING_WPM = 200;

const SKIP_DIRS = new Set(['.git', 'node_modules', 'tests', 'tools', 'functions', 'dashboard', 'migrations', 'files']);

// ---------- file helpers ----------
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(full, out);
    } else if (name === 'index.html') {
      out.push(full);
    }
  }
  return out;
}
const pathOf = (file) => {
  const rel = relative(ROOT, file).split(sep).join('/');
  return rel === 'index.html' ? '/' : '/' + rel.replace(/index\.html$/, '');
};
const fileOf = (p) => join(ROOT, p === '/' ? 'index.html' : p.slice(1) + 'index.html');
const isAr = (p) => p === '/ar/' || p.startsWith('/ar/');
const enTwin = (p) => (isAr(p) ? (p.slice(3) || '/') : p);
const arTwin = (p) => (isAr(p) ? p : (p === '/' ? '/ar/' : '/ar' + p));

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
const meta = (html, attr, key) => {
  const m = html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`));
  return m ? decode(m[1]) : '';
};
const titleOf = (html) => decode((html.match(/<title>([^<]*)<\/title>/) || [, ''])[1]);
const LD_RE = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
const visibleText = (html) => decode(html
  .replace(/<script[\s\S]*?<\/script>/g, ' ')
  .replace(/<style[\s\S]*?<\/style>/g, ' ')
  .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
const mainText = (html) => {
  const m = html.match(/<main[\s\S]*?<\/main>/);
  return visibleText(m ? m[0] : html);
};

// ---------- load pages ----------
const files = walk(ROOT).sort();
const pages = new Map();
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  const p = pathOf(f);
  const ld = html.match(LD_RE);
  pages.set(p, { file: f, path: p, html, ld: ld ? JSON.parse(ld[2]) : null });
}
const page = (p) => pages.get(p);

// ---------- site-wide facts from page data ----------
// Social profiles: the external links in the homepage footer.
const homeHtml = page('/').html;
const footer = homeHtml.slice(homeHtml.lastIndexOf('<footer'));
const footerLinks = [...footer.matchAll(/href="(https:\/\/[^"]+)"/g)].map((m) => m[1]);
const ORG_SAME_AS = footerLinks.filter((u) => /linkedin\.com\/company|youtube\.com|instagram\.com|facebook\.com|x\.com|twitter\.com|tiktok\.com/.test(u));
const PERSON_SAME_AS = [...footerLinks.filter((u) => /linkedin\.com\/in\/|udemy\.com\/user/.test(u)), ...PERSON_EXTRA_SAME_AS];
if (!ORG_SAME_AS.length || PERSON_SAME_AS.length < 2) throw new Error('Could not read the social links from the homepage footer.');

// Breadcrumb names already used on the site, keyed by "lang|url".
const crumbNames = new Map();
for (const pg of pages.values()) {
  const lang = isAr(pg.path) ? 'ar' : 'en';
  for (const n of graphOf(pg.ld)) {
    if (n['@type'] !== 'BreadcrumbList') continue;
    for (const it of n.itemListElement || []) {
      const key = `${lang}|${it.item}`;
      if (!crumbNames.has(key)) crumbNames.set(key, it.name);
    }
  }
}

// Arabic nav labels for English-only section pages (for example
// /articles/ has no Arabic index), read from the Arabic homepage nav.
const arNavLabels = new Map();
{
  const arHome = page('/ar/') ? page('/ar/').html : '';
  const nav = (arHome.match(/<ul class="navlinks[^"]*">([\s\S]*?)<\/ul>/) || [, ''])[1];
  for (const m of nav.matchAll(/<a href="(\/[^"]*)"[^>]*>([^<]+)<\/a>/g)) arNavLabels.set(m[1], decode(m[2]).trim());
}

function graphOf(ld) {
  if (!ld) return [];
  return Array.isArray(ld['@graph']) ? ld['@graph'] : [ld];
}

function shortTitle(p) {
  const pg = page(p);
  if (!pg) return '';
  let t = titleOf(pg.html).replace(/\s*\|\s*MEDJAY\s*$/, '');
  t = t.split(/\s+—\s+|:\s+/)[0];
  return t.trim();
}

function crumbName(p, lang) {
  const url = ORIGIN + p;
  if (p === '/' || p === '/ar/') return lang === 'ar' ? 'الرئيسية' : 'Home';
  if (lang === 'ar' && !isAr(p) && arNavLabels.has(p)) return arNavLabels.get(p);
  return crumbNames.get(`${lang}|${url}`)
    || crumbNames.get(`${lang}|${ORIGIN}${lang === 'ar' ? arTwin(p) : enTwin(p)}`)
    || crumbNames.get(`${lang}|${ORIGIN}${enTwin(p)}`)
    || shortTitle(p);
}

function breadcrumbFor(p) {
  const lang = isAr(p) ? 'ar' : 'en';
  const segs = enTwin(p).split('/').filter(Boolean);
  const chain = [lang === 'ar' ? '/ar/' : '/'];
  let acc = '/';
  for (const s of segs) {
    acc += s + '/';
    const own = lang === 'ar' ? arTwin(acc) : acc;
    if (pages.has(own)) chain.push(own);
    else if (lang === 'ar' && pages.has(acc) && acc !== enTwin(p)) chain.push(acc); // no Arabic twin: link the English section page
  }
  if (chain.length < 2) return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: chain.map((c, i) => ({
      '@type': 'ListItem', position: i + 1, name: crumbName(c, lang), item: ORIGIN + c,
    })),
  };
}

// ---------- courses ----------
const FREE_COURSE_RE = /^\/(courses\/(?!advanced\/)[a-z0-9-]+|hospitality-courses\/[a-z0-9-]+|founders\/first-customer|job-seekers\/first-job)\/$/;
const PROGRAM_RE = /^\/programs\/[a-z0-9-]+\/$/;

function dayPages(enPath) {
  const days = [];
  for (let d = 1; pages.has(`${enPath}day-${d}/`); d++) days.push(`${enPath}day-${d}/`);
  return days;
}

function isoDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `PT${h ? h + 'H' : ''}${m ? m + 'M' : ''}` || 'PT0M';
}

// Free course workload: total words of the English day pages' main
// text at READING_WPM, rounded up to 30 minutes (reading time only).
const workloadCache = new Map();
function freeWorkload(enPath) {
  if (!workloadCache.has(enPath)) {
    const words = dayPages(enPath).reduce((n, d) => n + mainText(page(d).html).split(' ').filter(Boolean).length, 0);
    workloadCache.set(enPath, isoDuration(Math.ceil(words / READING_WPM / 30) * 30));
  }
  return workloadCache.get(enPath);
}

function dayTitle(d, lang) {
  const pg = page(lang === 'ar' ? arTwin(d) : d) || page(d);
  return titleOf(pg.html).replace(/\s*\|\s*MEDJAY\s*$/, '').split(/\s+—\s+/)[0].trim();
}

function freeCourseNode(pg, existing) {
  const p = pg.path;
  const lang = isAr(p) ? 'ar' : 'en';
  const enPath = enTwin(p);
  const days = dayPages(enPath);
  const url = ORIGIN + p;
  const syllabus = existing && existing.syllabusSections
    ? existing.syllabusSections
    : days.map((d) => ({ '@type': 'Syllabus', name: dayTitle(d, lang) }));
  return {
    ...(existing || {}),
    '@type': 'Course',
    '@id': `${url}#course`,
    name: (existing && existing.name) || crumbName(p, lang),
    description: meta(pg.html, 'name', 'description'),
    url,
    provider: { '@type': 'Organization', '@id': ORG_ID, name: 'MEDJAY', url: `${ORIGIN}/` },
    inLanguage: lang,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', category: 'Free', price: 0, priceCurrency: 'USD', availability: 'https://schema.org/InStock', url },
    hasCourseInstance: {
      '@type': 'CourseInstance',
      courseMode: 'Online',
      courseWorkload: freeWorkload(enPath),
      courseSchedule: { '@type': 'Schedule', repeatFrequency: 'Daily', repeatCount: days.length },
    },
    syllabusSections: syllabus,
  };
}

const fmtPrice = (n) => Number(n).toLocaleString('en-US');
function priceShown(text, offer) {
  const n = fmtPrice(offer.price);
  if (offer.priceCurrency === 'USD') return text.includes(`$${n}`);
  return text.includes(`${offer.priceCurrency} ${n}`) || text.includes(`${n} ${offer.priceCurrency}`);
}

function programWorkload(enHtml, existing) {
  const tr = existing.timeRequired || '';
  if (/^PT\d+H$/.test(tr)) return tr;
  const text = mainText(enHtml);
  const weeks = (tr.match(/^P(\d+)W$/) || [])[1];
  const perWeek = (text.match(/(\d+) hours a week/) || [])[1];
  if (weeks && perWeek) return `PT${weeks * perWeek}H`;
  const days = (tr.match(/^P(\d+)D$/) || [])[1];
  const perDay = (text.match(/Typical Day \(about (\d+) hours\)/) || [])[1];
  if (days && perDay) return `PT${days * perDay}H`;
  // Hero line of the page itself ("… lessons, about N hours" / "N hours.").
  const own = (meta(enHtml, 'name', 'description') + ' ' + text.slice(0, 2500)).match(/about (\d+) hours|(\d+) hours\./);
  if (own) return `PT${own[1] || own[2]}H`;
  return null;
}

function programNode(pg, errors) {
  const p = pg.path;
  const lang = isAr(p) ? 'ar' : 'en';
  const url = ORIGIN + p;
  const graph = graphOf(pg.ld);
  const twin = page(lang === 'ar' ? enTwin(p) : arTwin(p));
  const existing = graph.find((n) => n['@type'] === 'Course') || {};
  const twinCourse = twin ? graphOf(twin.ld).find((n) => n['@type'] === 'Course') : null;
  let offers = existing.offers || (twinCourse && twinCourse.offers);
  if (!offers) { errors.push(`${p}: no offers on the page or its language twin`); return null; }
  const single = !Array.isArray(offers); // keep the page's shape: one Offer object or a list
  offers = [].concat(offers).map((o) => ({
    '@type': 'Offer', ...o, price: String(o.price), availability: o.availability || 'https://schema.org/InStock', url,
  }));
  const text = visibleText(pg.html);
  for (const o of offers) {
    if (!priceShown(text, o)) errors.push(`${p}: offer ${o.priceCurrency} ${o.price} is not shown on the page`);
  }
  const enHtml = (page(enTwin(p)) || pg).html;
  const enText = mainText(enHtml);
  const slug = enTwin(p).split('/')[2];
  const courseMode = /enterprise/.test(slug) ? 'Onsite' : /in person or live online/i.test(enText) ? 'Blended' : 'Online';
  const base = Object.keys(existing).length ? existing : (twinCourse ? { ...twinCourse } : {});
  const workload = programWorkload(enHtml, { timeRequired: base.timeRequired || (twinCourse && twinCourse.timeRequired) });
  const node = {
    ...base,
    '@type': 'Course',
    '@id': `${url}#course`,
    name: base.name || crumbName(p, lang),
    description: base.description || meta(pg.html, 'name', 'description'),
    url,
    provider: { '@type': 'Organization', '@id': ORG_ID, name: 'MEDJAY', url: `${ORIGIN}/` },
    inLanguage: lang,
    isAccessibleForFree: false,
    offers: single ? offers[0] : offers,
    hasCourseInstance: { '@type': 'CourseInstance', courseMode, ...(workload ? { courseWorkload: workload } : {}) },
  };
  return node;
}

// ---------- per page ----------
function orgNode(n) {
  return { ...n, sameAs: ORG_SAME_AS };
}
function founderNode(n) {
  return {
    ...n,
    url: `${ORIGIN}/info/stevensaad/`,
    worksFor: { '@type': 'Organization', '@id': ORG_ID, name: 'MEDJAY' },
    sameAs: PERSON_SAME_AS,
  };
}

function buildLd(pg, errors) {
  const p = pg.path;
  const lang = isAr(p) ? 'ar' : 'en';
  const url = ORIGIN + p;
  const og = ogFor(p);
  const robots = meta(pg.html, 'name', 'robots');
  const indexable = !/noindex/.test(robots);
  let graph = graphOf(pg.ld).map((n) => {
    if (n['@id'] === ORG_ID && n['@type'] === 'Organization') return orgNode(n);
    if (n['@id'] === FOUNDER_ID && n['@type'] === 'Person') return founderNode(n);
    return n;
  });
  const has = (t) => graph.some((n) => n['@type'] === t);
  if (!graph.some((n) => n['@id'] === ORG_ID)) graph.unshift(orgNode({ '@type': 'Organization', '@id': ORG_ID, name: 'MEDJAY', url: `${ORIGIN}/`, logo: `${ORIGIN}/assets/icon-512.png` }));
  if (!graph.some((n) => n['@id'] === FOUNDER_ID)) graph.splice(1, 0, founderNode({ '@type': 'Person', '@id': FOUNDER_ID, name: 'Steven Saad' }));
  if ((p === '/' || p === '/ar/') && !has('WebSite')) {
    graph.push({ '@type': 'WebSite', '@id': `${ORIGIN}/#website`, url: `${ORIGIN}/`, name: 'MEDJAY', publisher: { '@id': ORG_ID }, inLanguage: lang });
  }

  // Person page.
  if (enTwin(p) === '/info/stevensaad/') {
    graph = graph.map((n) => (n['@id'] === FOUNDER_ID ? { ...n, url, description: meta(pg.html, 'name', 'description'), image: `${ORIGIN}/assets/icon-512.png` } : n));
    graph = graph.filter((n) => n['@type'] !== 'ProfilePage');
    graph.push({ '@type': 'ProfilePage', '@id': `${url}#profile`, url, name: titleOf(pg.html), inLanguage: lang, mainEntity: { '@id': FOUNDER_ID } });
  }

  // Free courses.
  if (indexable && FREE_COURSE_RE.test(enTwin(p)) && dayPages(enTwin(p)).length) {
    const i = graph.findIndex((n) => n['@type'] === 'Course');
    const node = freeCourseNode(pg, i >= 0 ? graph[i] : null);
    if (i >= 0) graph[i] = node; else graph.push(node);
  }

  // Paid programs.
  if (indexable && PROGRAM_RE.test(enTwin(p))) {
    const node = programNode(pg, errors);
    if (node) {
      const i = graph.findIndex((n) => n['@type'] === 'Course');
      if (i >= 0) graph[i] = node; else graph.push(node);
    }
  }

  // Arabic static article pages: BlogPosting -> Article.
  if (/^\/articles\/[a-z0-9-]+\/$/.test(enTwin(p))) {
    graph = graph.map((n) => {
      if (n['@type'] !== 'BlogPosting' && n['@type'] !== 'Article') return n;
      return {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: n.headline,
        description: n.description,
        image: { '@type': 'ImageObject', url: og.url, width: og.width, height: og.height },
        datePublished: n.datePublished,
        dateModified: n.dateModified || n.datePublished,
        author: { '@type': 'Person', '@id': FOUNDER_ID, name: 'Steven Saad', url: `${ORIGIN}${lang === 'ar' ? '/ar' : ''}/info/stevensaad/` },
        publisher: { '@id': ORG_ID },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        inLanguage: n.inLanguage || lang,
      };
    });
  }

  // Breadcrumbs on every inner page.
  if (p !== '/' && p !== '/ar/') {
    const bc = breadcrumbFor(p);
    graph = graph.filter((n) => n['@type'] !== 'BreadcrumbList');
    if (bc) graph.push(bc);
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

function setMeta(html, attr, key, value, after) {
  const tag = `<meta ${attr}="${key}" content="${value}">`;
  const re = new RegExp(`<meta ${attr}="${key}" content="[^"]*">`);
  if (re.test(html)) return html.replace(re, tag);
  const anchor = new RegExp(`(<meta ${attr === 'property' ? 'property' : 'name'}="${after}" content="[^"]*">)`);
  if (anchor.test(html)) return html.replace(anchor, `$1\n${tag}`);
  return html;
}
const attrEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function applyOg(html, p) {
  if (!/property="og:/.test(html)) return html;
  const og = ogFor(p);
  html = setMeta(html, 'property', 'og:image', og.url, 'og:url');
  html = setMeta(html, 'property', 'og:image:width', String(og.width), 'og:image');
  html = setMeta(html, 'property', 'og:image:height', String(og.height), 'og:image:width');
  html = setMeta(html, 'property', 'og:image:alt', attrEsc(og.alt), 'og:image:height');
  html = setMeta(html, 'name', 'twitter:image', og.url, 'twitter:description');
  html = setMeta(html, 'name', 'twitter:image:alt', attrEsc(og.alt), 'twitter:image');
  return html;
}

// ---------- run ----------
const errors = [];
const changed = [];
const writes = [];
for (const pg of pages.values()) {
  let html = pg.html;
  if (pg.ld) {
    const ld = buildLd(pg, errors);
    const json = JSON.stringify(ld, null, 2).replace(/<\//g, '<\\/');
    JSON.parse(json); // never write invalid JSON-LD
    html = html.replace(LD_RE, (_, a, __, c) => `${a}\n${json}\n${c}`);
  }
  html = applyOg(html, pg.path);
  if (html !== pg.html) {
    changed.push(relative(ROOT, pg.file));
    writes.push([pg.file, html]);
  }
}

// Data for the Functions.
const arArticles = {};
for (const pg of pages.values()) {
  const m = pg.path.match(/^\/ar\/articles\/([a-z0-9-]+)\/$/);
  if (!m) continue;
  const art = graphOf(pg.ld).find((n) => n['@type'] === 'Article' || n['@type'] === 'BlogPosting') || {};
  arArticles[m[1]] = {
    title: art.headline || titleOf(pg.html).replace(/\s*\|\s*MEDJAY\s*$/, ''),
    excerpt: art.description || meta(pg.html, 'name', 'description'),
    date: art.datePublished || '',
  };
}
const siteData = JSON.stringify({ orgSameAs: ORG_SAME_AS, personSameAs: PERSON_SAME_AS, arArticles }, null, 2) + '\n';
const dataFile = join(ROOT, 'functions/_data/site-seo.json');
if (!existsSync(dataFile) || readFileSync(dataFile, 'utf8') !== siteData) {
  changed.push('functions/_data/site-seo.json');
  writes.push([dataFile, siteData]);
}

// Nothing is written when any page has an error.
if (errors.length) {
  console.error('SEO build errors (nothing written):\n  ' + errors.join('\n  '));
  process.exit(1);
}
if (!CHECK) for (const [file, text] of writes) writeFileSync(file, text);
if (CHECK) {
  if (changed.length) { console.error(`Out of date (run node tools/seo-build.mjs):\n  ${changed.join('\n  ')}`); process.exit(1); }
  console.log(`SEO check: ${pages.size} pages up to date.`);
} else {
  console.log(`SEO build: ${changed.length} of ${pages.size} files updated.`);
}
