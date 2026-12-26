// Server-side article lists for static pages. Not a route: exports no
// onRequest handlers.
//
// /articles/, /job-seekers/, /founders/ and their /ar/ twins are static
// HTML with an empty articles grid. Their Functions (functions/articles/
// index.js etc.) call serveWithArticleList(): it reads the static page,
// fills the grid with real <a href> cards (title, excerpt, date) from
// the medjay-articles D1 database and caches the result at the edge for
// a few minutes, so a newly published article shows up within
// EDGE_TTL seconds. The page's own script stays as a fallback: it only
// fetches /api/articles when the grid was not filled here (grid has no
// data-ssr attribute), for example when D1 is unavailable.

import siteSeo from '../_data/site-seo.json';
import { escapeHtml, formatArticleDate, isoDate, isMissingAudienceColumn } from './articles.js';

export const EDGE_TTL = 300;

const LABELS = {
  en: { more: 'Read the article →' },
  ar: { more: 'اقرا المقال ←' },
};

export async function fetchArticleList(env, { audience = null, limit = 0 } = {}) {
  const lim = limit ? ` LIMIT ${Number(limit)}` : '';
  if (audience) {
    const { results } = await env.DB.prepare(
      `SELECT slug, title, excerpt, audience, created_at, updated_at FROM articles WHERE published = 1 AND audience = ? ORDER BY created_at DESC${lim}`
    ).bind(audience).all();
    return results || [];
  }
  const { results } = await env.DB.prepare(
    `SELECT slug, title, excerpt, created_at, updated_at FROM articles WHERE published = 1 ORDER BY created_at DESC${lim}`
  ).all();
  return results || [];
}

// On Arabic pages an article with a static Arabic twin links to it with
// its Arabic title and summary; others link to the English article.
export function cardData(a, lang) {
  const ar = lang === 'ar' && siteSeo.arArticles[a.slug];
  if (ar) {
    return { href: `/ar/articles/${encodeURIComponent(a.slug)}/`, title: ar.title, excerpt: ar.excerpt, date: ar.date || a.created_at, lang: 'ar' };
  }
  return { href: `/articles/${encodeURIComponent(a.slug)}/`, title: a.title, excerpt: a.excerpt || '', date: a.created_at, lang: 'en' };
}

export function renderArticleCards(articles, lang = 'en') {
  return articles.map((a) => {
    const c = cardData(a, lang);
    const langAttr = c.lang !== lang ? ` lang="${c.lang}"${c.lang === 'en' ? ' dir="ltr"' : ''}` : '';
    return `<a class="article-card" href="${c.href}"${langAttr}>` +
      `<span class="article-date"><time datetime="${escapeHtml(isoDate(c.date) || c.date)}">${escapeHtml(formatArticleDate(c.date, lang))}</time></span>` +
      `<h3>${escapeHtml(c.title)}</h3>` +
      `<p>${escapeHtml(c.excerpt)}</p>` +
      `<span class="read-more">${LABELS[lang].more}</span>` +
      `</a>`;
  }).join('\n      ');
}

// Replaces the inner HTML of <div ... id="gridId" ...>…</div> (the grid
// holds no nested <div>) and marks it data-ssr="1". `reveal` is the id
// of a wrapper whose `hidden` attribute is removed (founders block).
export function injectGrid(html, gridId, cardsHtml, { reveal = null } = {}) {
  const re = new RegExp(`(<div\\b[^>]*\\bid="${gridId}"[^>]*)>([\\s\\S]*?)(</div>)`);
  if (!re.test(html)) return null;
  let out = html.replace(re, (_, open, __, close) => `${open} data-ssr="1">\n      ${cardsHtml}\n    ${close}`);
  if (reveal) out = out.replace(new RegExp(`(<div\\b[^>]*\\bid="${reveal}"[^>]*?)\\s+hidden(?=[\\s>])`), '$1');
  return out;
}

export async function serveWithArticleList(context, { audience = null, lang = 'en', gridId = 'articles-grid', reveal = null, max = 0, hideWhenEmpty = false }) {
  const { request, env } = context;
  const url = new URL(request.url);
  if (!url.pathname.endsWith('/') || !env.ASSETS) return context.next();

  const cache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  const cacheKey = new Request(`${url.origin}${url.pathname}`, { method: 'GET' });
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const asset = await env.ASSETS.fetch(new Request(`${url.origin}${url.pathname}`, { method: 'GET' }));
  if (asset.status !== 200 || !env.DB) return asset;
  const html = await asset.text();

  let articles;
  try {
    articles = await fetchArticleList(env, { audience, limit: max });
  } catch (err) {
    // Missing audience column, D1 down: serve the static page; its
    // script still tries /api/articles.
    if (!isMissingAudienceColumn(err)) console.error('article list', err && err.message);
    return htmlResponse(html, 'no-store');
  }

  let out;
  if (!articles.length && hideWhenEmpty) {
    // A page may carry static cards (/ar/founders/ does): keep them.
    const hasStaticCards = new RegExp(`id="${gridId}"[^>]*>\\s*<a class="article-card"`).test(html);
    out = hasStaticCards ? html : injectGrid(html, gridId, '');
  } else if (!articles.length) {
    const empty = lang === 'ar' ? 'الأدلة جاية في الطريق. ارجع تاني قريب.' : 'No articles published yet. Check back soon.';
    out = injectGrid(html, gridId, `<p class="articles-empty">${empty}</p>`);
  } else {
    out = injectGrid(html, gridId, renderArticleCards(articles, lang), { reveal });
  }
  if (!out) return htmlResponse(html, 'no-store');

  const res = htmlResponse(out, `public, max-age=60, s-maxage=${EDGE_TTL}`);
  if (cache) {
    const put = cache.put(cacheKey, res.clone());
    if (context.waitUntil) context.waitUntil(put); else await put;
  }
  return res;
}

function htmlResponse(html, cacheControl) {
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': cacheControl } });
}
