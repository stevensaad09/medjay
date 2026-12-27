// Cloudflare Pages Function
// Handles GET /articles/:slug/
// Server-renders a single published article (matching the site's design
// system) with a comment form (protected by Turnstile) and the existing
// comment list. Returns 404 for missing or unpublished articles.
// The canonical URL ends in a slash like every other page; the old form
// without it (/articles/:slug) gets a 301 to the slash form.
// After the article: a short "Keep reading" list for some articles
// (keepReadingFor in functions/_lib/articles.js), a "Related" block (up to 3 other published articles
// with the same audience tag) and a link to the matching free course or
// program (nextStepFor in functions/_lib/articles.js).

import siteSeo from '../_data/site-seo.json';
import { ogFor } from '../_lib/og.js';
import {
  FORMER_TITLES, renderArticleContent, keepReadingFor, stripMarkdown, nextStepFor, isMissingAudienceColumn,
  formatArticleDate, isoDate,
} from '../_lib/articles.js';

const TURNSTILE_SITE_KEY = '0x4AAAAAAEdGei9y6nHiNLdP';

// Phase 2: job-seeker articles with a static Arabic twin under
// /ar/articles/<slug>/. Phase 4: the 10 remaining articles. The
// English page carries the hreflang pair (no العربية toggle — it
// stays hidden until launch).
const ARABIC_ARTICLE_SLUGS = new Set([
  'how-to-write-a-cv-that-gets-interviews-uae',
  'job-application-emails-that-get-replies',
  'fix-your-linkedin-profile-before-you-apply',
  'batman-or-superman',
  'the-most-dangerous-words-in-sales',
  'how-to-become-a-real-estate-agent-in-dubai',
  'what-happens-after-you-get-your-real-estate-license',
  'first-day-at-work-what-to-do',
  'first-week-at-work-how-to-settle-in',
  'first-month-at-work-how-to-prove-yourself',
  'real-estate-sales-training-dubai-after-rera',
  'sales-training-real-estate-brokers-uae-buyers-guide',
  'real-estate-sales-training-usa-after-license',
  'how-to-get-your-first-customer',
  'founder-led-sales-sell-before-you-hire',
  'real-estate-objection-handling',
  'how-to-sell-to-contractors',
  'real-estate-training-ras-al-khaimah',
]);

export async function onRequestGet(context) {
  const { env, params, request } = context;
  const slug = params.slug;
  const url = request ? new URL(request.url) : null;
  if (url && !url.pathname.endsWith('/')) {
    return new Response(null, { status: 301, headers: { Location: `${url.pathname}/${url.search}` } });
  }

  if (!env.DB) {
    return new Response('Server not configured.', { status: 500 });
  }

  let article;
  try {
    article = await env.DB.prepare(
      'SELECT id, slug, title, content, excerpt, audience, created_at, updated_at FROM articles WHERE slug = ? AND published = 1'
    ).bind(slug).first();
  } catch (err) {
    // Database without migration 0004: read the article without its audience.
    if (!isMissingAudienceColumn(err)) {
      return new Response('Something went wrong. Please try again.', { status: 500 });
    }
    try {
      article = await env.DB.prepare(
        'SELECT id, slug, title, content, excerpt, created_at, updated_at FROM articles WHERE slug = ? AND published = 1'
      ).bind(slug).first();
    } catch (err2) {
      return new Response('Something went wrong. Please try again.', { status: 500 });
    }
  }

  if (!article) {
    return new Response(renderNotFoundPage(), {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=UTF-8' },
    });
  }

  let comments = [];
  try {
    const { results } = await env.DB.prepare(
      'SELECT id, author_name, rating, comment_text, created_at FROM comments WHERE article_id = ? ORDER BY created_at DESC, id DESC'
    ).bind(article.id).all();
    comments = results || [];
  } catch (err) {
    comments = [];
  }

  const [related, titles] = await Promise.all([relatedArticles(env, article), articleTitles(env)]);

  return new Response(renderArticlePage(article, comments, related, titles), {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=UTF-8' },
  });
}

// { slug: title } of every published article, for link labels. Never
// fails the page.
async function articleTitles(env) {
  try {
    const { results } = await env.DB.prepare('SELECT slug, title FROM articles WHERE published = 1').all();
    return Object.fromEntries((results || []).map((r) => [r.slug, r.title]));
  } catch (err) {
    return {};
  }
}

// Up to 3 other published articles with the same audience tag, newest
// first; topped up with the newest other articles when the tag has
// fewer than 2. Never fails the page.
async function relatedArticles(env, article) {
  const LIMIT = 3;
  try {
    let rows = [];
    if (article.audience) {
      const { results } = await env.DB.prepare(
        'SELECT slug, title, excerpt, created_at FROM articles WHERE published = 1 AND audience = ? AND id != ? ORDER BY created_at DESC LIMIT ?'
      ).bind(article.audience, article.id, LIMIT).all();
      rows = results || [];
    }
    if (rows.length < 2) {
      const { results } = await env.DB.prepare(
        'SELECT slug, title, excerpt, created_at FROM articles WHERE published = 1 AND id != ? ORDER BY created_at DESC LIMIT ?'
      ).bind(article.id, LIMIT + rows.length).all();
      for (const r of results || []) {
        if (rows.length >= LIMIT) break;
        if (!rows.some((x) => x.slug === r.slug)) rows.push(r);
      }
    }
    return rows.slice(0, LIMIT);
  } catch (err) {
    return [];
  }
}

function renderRelated(related, article) {
  const step = nextStepFor(article);
  const cards = related.map((r) => `<a class="article-card" href="/articles/${encodeURIComponent(r.slug)}/">
        <span class="article-date"><time datetime="${escapeHtml(isoDate(r.created_at))}">${escapeHtml(formatArticleDate(r.created_at))}</time></span>
        <h3>${escapeHtml(r.title)}</h3>
        <p>${escapeHtml(r.excerpt || '')}</p>
        <span class="read-more">Read the article →</span>
      </a>`).join('\n      ');
  return `
<div class="watchline"></div>

<section id="related" aria-labelledby="related-title">
  <div class="wrap">
    <div class="next-step reveal">
      <span class="eyebrow">${escapeHtml(step.kind)}</span>
      <p><a href="${step.href}">${escapeHtml(step.en)} →</a></p>
    </div>
    ${related.length ? `<h2 id="related-title" class="reveal" style="margin-top:40px;">Related</h2>
    <div class="related-grid reveal">
      ${cards}
    </div>` : ''}
    <p class="all-articles-link"><a href="/articles/">All articles →</a></p>
  </div>
</section>`;
}

function renderKeepReading(items) {
  if (!items.length) return '';
  return `
    <nav class="keep-reading reveal" aria-labelledby="keep-reading-title">
      <h2 id="keep-reading-title">Keep reading</h2>
      <ul>
        ${items.map((i) => `<li><a href="${i.href}">${escapeHtml(i.label)}</a></li>`).join('\n        ')}
      </ul>
    </nav>`;
}

function renderArticlePage(article, comments, related = [], titles = {}) {
  const title = escapeHtml(article.title);
  const plainDescription = article.excerpt || stripMarkdown(article.content).slice(0, 160);
  const canonical = `https://medjay.pro/articles/${encodeURIComponent(article.slug)}/`;
  const publishedDate = formatDate(article.created_at);
  const isoPublished = toIso(article.created_at);
  const isoUpdated = toIso(article.updated_at || article.created_at);
  const og = ogFor('/articles/');

  const commentsHtml = comments.length
    ? comments.map(renderCommentCard).join('\n')
    : '<p class="comments-empty">No comments yet. Be the first to share your thoughts.</p>';

  const articleHtml = renderArticleContent(article.content, { title: [article.title, FORMER_TITLES[article.slug]], titles });
  const relatedHtml = renderRelated(related, article);
  const keepReading = keepReadingFor(article.slug, articleHtml + relatedHtml, titles);

  const bodyContent = `
<main id="main">
<section class="hero">
  <div class="wrap">
    <span class="eyebrow reveal">Articles</span>
    <h1 class="reveal">${title}</h1>
    <div class="trust-line reveal">Published ${escapeHtml(publishedDate)}</div>
  </div>
</section>

<div class="watchline"></div>

<section id="article-body">
  <div class="wrap">
    <!-- No .reveal here: a long article on a phone never reaches the 12% threshold and would stay invisible. -->
    <div class="article-body">
      ${articleHtml}
    </div>${renderKeepReading(keepReading)}
  </div>
</section>
${relatedHtml}

<div class="watchline"></div>

<section id="comments">
  <div class="wrap">
    <span class="eyebrow reveal">Join the Conversation</span>
    <h2 class="reveal" style="margin-top:16px;">Comments</h2>

    <form id="comment-form" class="customize-form reveal" style="margin-top:32px;" novalidate>
      <input type="hidden" id="comment-article-id" value="${article.id}">
      <div class="form-row">
        <div class="form-field">
          <label for="comment-name">Name</label>
          <input type="text" id="comment-name" name="author_name" required autocomplete="name">
        </div>
        <div class="form-field">
          <label>Rating</label>
          <div class="star-rating" role="radiogroup" aria-label="Rating out of 5 stars">
            <button type="button" class="star" data-value="1" aria-label="1 star">★</button>
            <button type="button" class="star" data-value="2" aria-label="2 stars">★</button>
            <button type="button" class="star" data-value="3" aria-label="3 stars">★</button>
            <button type="button" class="star" data-value="4" aria-label="4 stars">★</button>
            <button type="button" class="star" data-value="5" aria-label="5 stars">★</button>
          </div>
          <input type="hidden" id="comment-rating" name="rating" value="" required>
        </div>
      </div>
      <div class="form-field">
        <label for="comment-text">Comment</label>
        <textarea id="comment-text" name="comment_text" rows="4" required></textarea>
      </div>
      <div class="form-field">
        <div class="cf-turnstile" data-sitekey="${TURNSTILE_SITE_KEY}"></div>
      </div>
      <button type="submit" class="btn-primary">Post Comment</button>
      <p class="comment-consent" style="font-size:13px; color:var(--ink-dim); line-height:1.55; margin:12px 0 0; max-width:480px;">Your name, rating and comment will be shown publicly. <a href="/privacy/" style="color:var(--accent-bright);">Privacy Policy</a>.</p>
      <p class="customize-status" id="comment-status" role="status" aria-live="polite"></p>
    </form>

    <div class="comments-list reveal" id="comments-list" style="margin-top:40px;">
      ${commentsHtml}
    </div>
  </div>
</section>
</main>`;

  const ORG_ID = 'https://medjay.pro/#organization';
  const FOUNDER_ID = 'https://medjay.pro/#founder';
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: 'MEDJAY',
        url: 'https://medjay.pro/',
        logo: 'https://medjay.pro/assets/icon-512.png',
        description: 'Psychology-driven sales training programs for real estate and distribution teams.',
        sameAs: siteSeo.orgSameAs,
        founder: { '@id': FOUNDER_ID },
        address: { '@type': 'PostalAddress', addressLocality: 'Ras Al Khaimah', addressCountry: 'AE' },
        email: 'steven@medjay.pro',
      },
      {
        '@type': 'Person',
        '@id': FOUNDER_ID,
        name: 'Steven Saad',
        url: 'https://medjay.pro/info/stevensaad/',
        jobTitle: 'Founder & Sales Psychology Trainer',
        hasCredential: 'IBCT Associate Trainer',
        worksFor: { '@type': 'Organization', '@id': ORG_ID, name: 'MEDJAY' },
        sameAs: siteSeo.personSameAs,
        email: 'steven@medjay.pro',
      },
      {
        '@type': 'Article',
        '@id': `${canonical}#article`,
        headline: article.title,
        description: plainDescription,
        image: { '@type': 'ImageObject', url: og.url, width: og.width, height: og.height },
        datePublished: isoPublished,
        dateModified: isoUpdated,
        author: { '@type': 'Person', '@id': FOUNDER_ID, name: 'Steven Saad', url: 'https://medjay.pro/info/stevensaad/' },
        publisher: { '@id': ORG_ID },
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        inLanguage: 'en',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://medjay.pro/' },
          { '@type': 'ListItem', position: 2, name: 'Articles', item: 'https://medjay.pro/articles/' },
          { '@type': 'ListItem', position: 3, name: article.title, item: canonical },
        ],
      },
    ],
  }, null, 2).replace(/<\//g, '<\\/');

  const extraScript = `
  const commentForm = document.getElementById('comment-form');
  const commentStatus = document.getElementById('comment-status');
  const commentsList = document.getElementById('comments-list');
  const stars = document.querySelectorAll('.star-rating .star');
  const ratingInput = document.getElementById('comment-rating');

  function setRating(value){
    ratingInput.value = value;
    stars.forEach(function(star){
      star.classList.toggle('filled', parseInt(star.dataset.value, 10) <= value);
    });
  }
  stars.forEach(function(star){
    star.addEventListener('click', function(){
      setRating(parseInt(star.dataset.value, 10));
    });
  });

  function escapeHtml(str){
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function starGlyphs(rating){
    return '★'.repeat(rating) + '☆'.repeat(5 - rating);
  }
  function formatDate(iso){
    try{
      return new Date(iso).toLocaleDateString('en-US', { year:'numeric', month:'long', day:'numeric' });
    } catch(err){ return iso; }
  }
  async function reloadComments(){
    try{
      const res = await fetch('/api/comments?article_id=' + encodeURIComponent(${article.id}));
      const data = await res.json().catch(function(){ return {}; });
      const items = data.comments || [];
      if(!items.length){
        commentsList.innerHTML = '<p class="comments-empty">No comments yet. Be the first to share your thoughts.</p>';
        return;
      }
      commentsList.innerHTML = items.map(function(c){
        return '<div class="comment-card">' +
          '<div class="comment-head">' +
            '<span class="comment-author">' + escapeHtml(c.author_name) + '</span>' +
            '<span class="comment-date">' + escapeHtml(formatDate(c.created_at)) + '</span>' +
          '</div>' +
          '<div class="comment-stars" aria-label="' + c.rating + ' out of 5 stars">' + starGlyphs(c.rating) + '</div>' +
          '<p class="comment-text">' + escapeHtml(c.comment_text) + '</p>' +
        '</div>';
      }).join('');
    } catch(err){ /* leave existing list as-is */ }
  }

  if(commentForm){
    commentForm.addEventListener('submit', async function(e){
      e.preventDefault();
      const submitBtn = commentForm.querySelector('button[type="submit"]');
      const turnstileInput = commentForm.querySelector('[name="cf-turnstile-response"]');
      const payload = {
        article_id: ${article.id},
        author_name: document.getElementById('comment-name').value.trim(),
        rating: parseInt(ratingInput.value, 10),
        comment_text: document.getElementById('comment-text').value.trim(),
        turnstile_token: turnstileInput ? turnstileInput.value : ''
      };
      if(!payload.author_name || !payload.comment_text || !(payload.rating >= 1 && payload.rating <= 5)){
        commentStatus.textContent = 'Please fill in your name, a rating, and a comment.';
        return;
      }
      if(!payload.turnstile_token){
        commentStatus.textContent = 'Please complete the verification challenge.';
        return;
      }
      submitBtn.disabled = true;
      const originalText = submitBtn.textContent;
      submitBtn.textContent = 'Posting…';
      commentStatus.textContent = '';
      try{
        const res = await fetch('/api/comments', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(function(){ return {}; });
        if(res.ok){
          commentStatus.textContent = data.message || 'Thanks — your comment has been posted.';
          commentForm.reset();
          setRating(0);
          await reloadComments();
        } else {
          commentStatus.textContent = data.message || 'Something went wrong. Please try again.';
        }
      } catch(err){
        commentStatus.textContent = 'Network error. Please try again.';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
        if(window.turnstile){ window.turnstile.reset(); }
      }
    });
  }`;

  return pageShell({
    title: `${article.title} | MEDJAY`,
    description: plainDescription, // pageShell escapes it
    canonical,
    hreflangAr: ARABIC_ARTICLE_SLUGS.has(article.slug)
      ? `https://medjay.pro/ar/articles/${article.slug}/`
      : null,
    jsonLd,
    og,
    bodyContent,
    extraScript,
    includeTurnstile: true,
  });
}

function renderCommentCard(c) {
  return `<div class="comment-card">
        <div class="comment-head">
          <span class="comment-author">${escapeHtml(c.author_name)}</span>
          <span class="comment-date">${escapeHtml(formatDate(c.created_at))}</span>
        </div>
        <div class="comment-stars" aria-label="${c.rating} out of 5 stars">${starGlyphs(c.rating)}</div>
        <p class="comment-text">${escapeHtml(c.comment_text)}</p>
      </div>`;
}

function renderNotFoundPage() {
  const bodyContent = `
<main id="main">
<section class="hero">
  <div class="wrap">
    <span class="eyebrow reveal">Articles</span>
    <h1 class="reveal">Article not found</h1>
    <p class="lede reveal">This article doesn't exist, or isn't published yet.</p>
    <div class="hero-ctas reveal">
      <a href="/articles/" class="btn-primary">Back to Articles</a>
    </div>
  </div>
</section>
</main>`;

  return pageShell({
    title: 'Article Not Found | MEDJAY',
    description: 'This article does not exist, or is not published yet.',
    jsonLd: null,
    bodyContent,
    extraScript: '',
    includeTurnstile: false,
  });
}

function pageShell({ title, description, canonical, hreflangAr, jsonLd, og = ogFor('/articles/'), bodyContent, extraScript, includeTurnstile }) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${canonical ? `<link rel="canonical" href="${canonical}">` : ''}
${hreflangAr ? `<link rel="alternate" hreflang="en" href="${canonical}"> <link rel="alternate" hreflang="ar" href="${hreflangAr}"> <link rel="alternate" hreflang="x-default" href="${canonical}">` : ''}
<meta name="theme-color" content="#4A1218">
<meta name="robots" content="index, follow">
<meta name="author" content="Steven Saad">

<meta property="og:type" content="article">
<meta property="og:site_name" content="MEDJAY">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
${canonical ? `<meta property="og:url" content="${canonical}">` : ''}
<meta property="og:image" content="${og.url}">
<meta property="og:image:width" content="${og.width}">
<meta property="og:image:height" content="${og.height}">
<meta property="og:image:alt" content="${escapeHtml(og.alt)}">
<meta property="og:locale" content="en_US">

<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${og.url}">
<meta name="twitter:image:alt" content="${escapeHtml(og.alt)}">

<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="16x16" href="/assets/favicon-16x16.png">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32x32.png">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">

<link rel="stylesheet" href="/assets/tokens.css">
<link rel="stylesheet" href="/assets/nav.css">
<noscript><style>.nav-dropdown{position:static;opacity:1;visibility:visible;transform:none;box-shadow:none;border:0;min-width:0}</style></noscript>
<link rel="stylesheet" href="/assets/fonts.css">
${includeTurnstile ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : ''}
${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ''}
<style>
  :root{
    --maxw: 1120px;
  }
  *{box-sizing:border-box;}
  html{scroll-behavior:smooth;}
  @media (prefers-reduced-motion: reduce){
    html{scroll-behavior:auto;}
    *{animation-duration:0.001ms !important; animation-iteration-count:1 !important; transition-duration:0.001ms !important;}
  }
  body{
    margin:0;
    background:var(--bg);
    color:var(--ink);
    font-family:'Inter', sans-serif;
    font-size:16px;
    line-height:1.6;
    -webkit-font-smoothing:antialiased;
  }
  h1,h2,h3{
    font-family:'Fraunces', serif;
    font-weight:600;
    margin:0;
    color:var(--ink);
    letter-spacing:-0.01em;
  }
  a{color:inherit;}
  .eyebrow{
    font-family:'IBM Plex Mono', monospace;
    font-size:12px;
    letter-spacing:0.18em;
    text-transform:uppercase;
    color:var(--accent);
  }
  .wrap{
    max-width:var(--maxw);
    margin:0 auto;
    padding:0 28px;
  }
  a:focus-visible, button:focus-visible{
    outline:2px solid var(--accent-bright);
    outline-offset:3px;
  }
  section{padding:78px 0;}

  .watchline{
    position:relative;
    height:1px;
    background:var(--line);
    width:100%;
  }
  .watchline::before{
    content:"";
    position:absolute;
    top:-3px; left:0;
    width:7px; height:7px;
    border-radius:50%;
    background:var(--accent-fill-hover);
    box-shadow:0 0 8px rgba(var(--accent-bright-rgb),0.6);
    animation:patrol 10s linear infinite;
  }
  @keyframes patrol{
    0%{left:0%;}
    50%{left:calc(100% - 7px);}
    100%{left:0%;}
  }

  header{
    position:sticky; top:0; z-index:40;
    background:rgba(var(--bg-rgb),0.9);
    backdrop-filter:blur(8px);
    border-bottom:1px solid var(--line);
  }
  nav.wrap{
    display:flex; align-items:center; justify-content:space-between;
    flex-wrap:wrap;
    min-height:76px;
    row-gap:10px;
    padding-top:14px; padding-bottom:14px;
  }
  .brandmark{
    display:flex; align-items:center; gap:10px;
    text-decoration:none;
  }
  .brandmark img{
    height:34px; width:auto; display:block;
  }
  .brandmark span{
    font-family:'Fraunces', serif;
    font-weight:700;
    font-size:19px;
    letter-spacing:0.08em;
  }
  .navlinks{
    display:flex;
    flex-wrap:wrap;
    gap:10px 24px;
    list-style:none; margin:0; padding:0;
    order:3;
    flex-basis:100%;
    justify-content:center;
  }
  @media (min-width:780px){
    .navlinks{
      flex-basis:auto;
      order:0;
      justify-content:flex-start;
      gap:32px;
    }
  }
  @media (max-width:499px){
    .navlinks{gap:8px 16px;}
    .navlinks a{font-size:13px;}
  }
  .navlinks a{
    text-decoration:none;
    font-size:14px;
    color:var(--ink-dim);
    transition:color .2s;
  }
  .navlinks a:hover{color:var(--ink);}
  .nav-cta{
    font-size:14px;
    text-decoration:none;
    background:var(--accent-fill);
    color:var(--on-fill);
    font-weight:600;
    padding:10px 18px;
    border-radius:2px;
    transition:background .2s;
    white-space:nowrap;
  }
  .nav-cta:hover{background:var(--accent-fill-hover);}
  .lang-toggle{
    font-size:14px;
    text-decoration:none;
    color:var(--ink-dim);
    border:1px solid var(--line);
    padding:10px 14px;
    border-radius:2px;
    white-space:nowrap;
    transition:color .2s, border-color .2s;
  }
  .lang-toggle:hover{color:var(--ink);border-color:var(--accent);}

  .hero{
    padding:88px 0 80px;
    position:relative;
    overflow:hidden;
  }
  .hero::after{
    content:"";
    position:absolute;
    right:-12%; top:-25%;
    width:600px; height:600px;
    background:radial-gradient(circle, rgba(var(--accent-rgb),0.10), transparent 68%);
    pointer-events:none;
  }
  .hero .eyebrow{margin-bottom:22px; display:block;}
  .hero h1{
    font-size:clamp(32px, 5vw, 54px);
    line-height:1.12;
    max-width:820px;
  }
  .hero p.lede{
    max-width:560px;
    font-size:18px;
    color:var(--ink-dim);
    margin:26px 0 36px;
  }
  .hero-ctas{display:flex; gap:16px; flex-wrap:wrap; margin-bottom:48px;}
  .btn-primary{
    font-family:'Inter';
    text-decoration:none;
    padding:14px 26px;
    border-radius:2px;
    display:inline-block;
    cursor:pointer;
  }
  .trust-line{
    font-family:'IBM Plex Mono', monospace;
    font-size:12.5px;
    color:var(--ink-dim);
    letter-spacing:0.02em;
  }

  .article-body{
    max-width:720px;
    color:var(--ink-dim);
    font-size:17px;
    line-height:1.75;
  }
  .article-body h2{color:var(--ink); font-size:28px; line-height:1.25; margin:44px 0 16px;}
  .article-body > h2:first-child{margin-top:0;}
  .article-body h3{color:var(--ink); font-size:22px; margin:36px 0 14px;}
  .article-body p{margin:0 0 20px;}
  .article-body a{color:var(--accent-bright);}
  .keep-reading{max-width:720px; margin-top:44px; padding-top:28px; border-top:1px solid var(--line);}
  .keep-reading h2{font-size:22px;}
  .keep-reading ul{margin:14px 0 0; padding-left:22px;}
  .keep-reading li{margin-bottom:8px;}
  .keep-reading a{color:var(--accent-bright);}
  .next-step{border:1px solid var(--line); border-left:2px solid var(--accent); padding:20px 22px; border-radius:4px; max-width:720px;}
  .next-step p{margin:10px 0 0; font-size:18px;}
  .next-step a{color:var(--accent-bright); text-decoration:none;}
  .next-step a:hover{text-decoration:underline;}
  .related-grid{display:grid; grid-template-columns:1fr; gap:16px; margin-top:24px;}
  @media (min-width:700px){ .related-grid{grid-template-columns:1fr 1fr;} }
  @media (min-width:1000px){ .related-grid{grid-template-columns:1fr 1fr 1fr;} }
  .article-card{border:1px solid var(--line); padding:24px 22px; border-radius:4px; display:flex; flex-direction:column; text-decoration:none; transition:border-color .2s;}
  .article-card:hover{border-color:var(--accent);}
  .article-card .article-date{font-family:'IBM Plex Mono', monospace; font-size:11.5px; letter-spacing:0.08em; text-transform:uppercase; color:var(--accent); margin-bottom:12px; display:block;}
  .article-card h3{font-size:20px; margin-bottom:10px; color:var(--ink); line-height:1.25;}
  .article-card p{color:var(--ink-dim); font-size:14.5px; line-height:1.6; margin:0; flex-grow:1;}
  .article-card .read-more{margin-top:16px; font-family:'IBM Plex Mono', monospace; font-size:12.5px; color:var(--accent-bright); letter-spacing:0.05em;}
  .all-articles-link{margin:28px 0 0;}
  .all-articles-link a{color:var(--accent-bright); font-size:15px;}
  .article-body ul, .article-body ol{margin:0 0 20px; padding-left:22px;}
  .article-body li{margin-bottom:8px;}
  .article-body blockquote{
    border-left:2px solid var(--accent);
    padding-left:18px;
    margin:28px 0;
    font-family:'Fraunces', serif;
    font-style:italic;
    color:var(--ink);
    font-size:19px;
  }
  .article-body strong{color:var(--ink);}
  .article-body img{max-width:100%; border-radius:4px; margin:20px 0; display:block;}

  .customize-form{
    max-width:640px;
    border:1px solid rgba(var(--accent-rgb),0.3);
    background:linear-gradient(160deg, var(--bg-3), var(--bg));
    padding:40px 36px;
    border-radius:4px;
  }
  .form-row{
    display:grid; grid-template-columns:1fr; gap:20px;
    margin-bottom:20px;
  }
  @media (min-width:560px){ .form-row{grid-template-columns:1fr 1fr;} }
  .form-field{margin-bottom:20px;}
  .form-row .form-field{margin-bottom:0;}
  .form-field label{
    display:block;
    font-family:'IBM Plex Mono', monospace;
    font-size:11.5px;
    letter-spacing:0.08em;
    text-transform:uppercase;
    color:var(--ink-dim);
    margin-bottom:8px;
  }
  .form-field input,
  .form-field textarea{
    width:100%;
    background:var(--bg);
    border:1px solid var(--line);
    color:var(--ink);
    font-family:'Inter', sans-serif;
    font-size:15px;
    padding:13px 14px;
    border-radius:2px;
  }
  .form-field textarea{resize:vertical; min-height:110px;}
  .form-field input:focus-visible,
  .form-field textarea:focus-visible{
    outline:2px solid var(--accent-bright);
    outline-offset:2px;
  }
  .star-rating{display:flex; gap:4px;}
  .star-rating .star{
    background:none; border:none; cursor:pointer; padding:2px;
    font-size:26px; line-height:1; color:var(--ink-dim);
    transition:color .15s;
  }
  .star-rating .star.filled{color:var(--accent);}
  .customize-form button[type="submit"]{
    cursor:pointer;
    border:1px solid var(--accent);
  }
  .customize-status{
    font-family:'IBM Plex Mono', monospace;
    font-size:13px;
    color:var(--accent-bright);
    margin:16px 0 0;
    min-height:18px;
  }

  .comments-list{
    display:flex; flex-direction:column; gap:1px;
    background:var(--line); border:1px solid var(--line);
  }
  .comment-card{background:var(--bg); padding:22px 24px;}
  .comment-head{
    display:flex; justify-content:space-between; align-items:baseline;
    flex-wrap:wrap; gap:8px; margin-bottom:6px;
  }
  .comment-author{font-family:'Fraunces', serif; font-weight:600; color:var(--ink); font-size:15px;}
  .comment-date{font-family:'IBM Plex Mono', monospace; font-size:11.5px; color:var(--ink-dim);}
  .comment-stars{color:var(--accent); letter-spacing:2px; font-size:14px; margin-bottom:8px;}
  .comment-text{color:var(--ink-dim); font-size:14.5px; line-height:1.6; margin:0;}
  .comments-empty{color:var(--ink-dim); font-size:15px; font-style:italic;}

  footer{
    border-top:1px solid var(--line);
    padding:44px 0 36px;
  }
  .footer-grid{
    display:flex; flex-wrap:wrap; justify-content:space-between; gap:24px;
    margin-bottom:28px;
  }
  .footer-col h4{
    font-family:'IBM Plex Mono', monospace;
    font-size:11px; letter-spacing:0.1em; text-transform:uppercase;
    color:var(--accent); margin-bottom:12px;
  }
  .footer-col a, .footer-col p{
    display:block;
    color:var(--ink-dim);
    text-decoration:none;
    font-size:14px;
    margin-bottom:8px;
  }
  .footer-col a:hover{color:var(--ink);}
  .footer-bottom{
    font-size:12.5px;
    color:var(--ink-dim);
    display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;
  }

  .reveal{
    opacity:0;
    transform:translateY(14px);
    transition:opacity .7s ease, transform .7s ease;
  }
  .reveal.in{opacity:1; transform:translateY(0);}

  .skip-link{
    position:absolute;
    left:-9999px;
    top:0;
    background:var(--accent-fill);
    color:var(--on-fill);
    font-family:'Inter', sans-serif;
    font-weight:600;
    font-size:14px;
    padding:12px 20px;
    z-index:100;
    border-radius:0 0 4px 0;
    text-decoration:none;
  }
  .skip-link:focus{
    left:0;
  }
</style>
</head>
<body>
<a href="#main" class="skip-link">Skip to main content</a>

<header>
  <nav class="wrap" aria-label="Primary">
    <a href="/" class="brandmark" aria-label="MEDJAY — home">
      <img src="/assets/medjay-mark.png" alt="" width="45" height="36" fetchpriority="high">
      <span>MEDJAY</span>
    </a>
    <ul class="navlinks">
      <li><a href="/programs/">Programs</a></li>
      <li class="has-dropdown">
        <button type="button" class="nav-dropdown-btn" aria-haspopup="true" aria-expanded="false">Courses</button>
        <ul class="nav-dropdown">
          <li><a href="/courses/">Free Courses</a></li>
          <li><a href="/courses/advanced/">Advanced Courses</a></li>
          <li><a href="/hospitality-courses/">Hospitality Courses</a></li>
          <li><a href="/founders/">Founders</a></li>
          <li><a href="/job-seekers/">Job Seekers</a></li>
        </ul>
      </li>
      <li><a href="/workshops/">Workshops</a></li>
      <li><a href="/books/">Books</a></li>
      <li><a href="/articles/">Articles</a></li>
      <li><a href="/info/stevensaad/">About</a></li>
    </ul>
    <a class="nav-cta" href="/#contact">Book a Discovery Call</a>
    ${hreflangAr ? `<a class="lang-toggle" href="${hreflangAr.replace('https://medjay.pro', '')}" lang="ar" hreflang="ar">العربية</a>` : ''}
  </nav>
</header>

<div class="watchline" role="presentation"></div>
${bodyContent}
<div class="watchline"></div>

<footer>
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-col">
        <h4>Medjay</h4>
        <p>Sales psychology, applied.</p>
      </div>
      <div class="footer-col">
        <h4>Programs</h4>
        <a href="/courses/">Free Courses</a>
        <a href="/courses/advanced/">Advanced Courses</a>
        <a href="/founders/">Founders</a>
        <a href="/job-seekers/">Job Seekers</a>
        <a href="/programs/usa-real-estate/">USA Real Estate: Self-Study</a>
        <a href="/programs/usa-real-estate-enterprise/">USA Real Estate: Enterprise</a>
        <a href="/programs/uae-real-estate/">UAE Real Estate: Self-Study</a>
        <a href="/programs/uae-real-estate-enterprise/">UAE Real Estate: Enterprise</a>
        <a href="/programs/selling-to-contractors/">Selling to Contractors</a>
      </div>
      <div class="footer-col">
        <h4>Contact</h4>
        <a href="mailto:steven@medjay.pro">steven@medjay.pro</a>
        <a href="https://linkedin.com/in/steven-saad" target="_blank" rel="noopener" aria-label="Steven Saad on LinkedIn (opens in new tab)">LinkedIn — Steven Saad</a>
        <a href="https://www.linkedin.com/company/medjay-physcology-training/" target="_blank" rel="noopener" aria-label="MEDJAY on LinkedIn (opens in new tab)">LinkedIn — MEDJAY</a>
        <a href="https://www.youtube.com/@StevenSaadConsultant" target="_blank" rel="noopener" aria-label="MEDJAY on YouTube (opens in new tab)">YouTube</a>
        <a href="https://www.instagram.com/medjay.pro/" target="_blank" rel="noopener" aria-label="MEDJAY on Instagram (opens in new tab)">Instagram</a>
        <a href="https://www.udemy.com/user/steven-saad-3/" target="_blank" rel="noopener" aria-label="Steven Saad on Udemy (opens in new tab)">Udemy</a>
      </div>
      <div class="footer-col">
        <h4>Location</h4>
        <p>Ras Al Khaimah, UAE</p>
      </div>
    </div>
    <div class="watchline" style="margin-bottom:22px;"></div>
    <div class="footer-bottom">
      <span>© 2026 MEDJAY. All rights reserved.</span>
      <a href="/privacy/" style="color:inherit;">Privacy Policy</a>
    </div>
  </div>
</footer>

<script>
  const revealEls = document.querySelectorAll('.reveal');
  const io = new IntersectionObserver((entries)=>{
    entries.forEach(e=>{
      if(e.isIntersecting){
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    });
  }, {threshold:0.12});
  revealEls.forEach(el=>io.observe(el));
${extraScript}
</script>

<script src="/assets/nav.js" defer></script>
</body>
</html>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


// Converts the article's stored plain text (blank lines separate
// paragraphs, **text** is bold) into HTML at render time. The raw
// text is escaped first so the only markup this ever produces is the
// <p>/<strong>/<br> it adds itself.

function starGlyphs(rating) {
  const n = Math.max(0, Math.min(5, parseInt(rating, 10) || 0));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function formatDate(value) {
  try {
    const d = new Date(/\s/.test(value) && !value.includes('T') ? value.replace(' ', 'T') + 'Z' : value);
    if (isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  } catch (err) {
    return String(value);
  }
}

function toIso(value) {
  try {
    const d = new Date(/\s/.test(value) && !value.includes('T') ? value.replace(' ', 'T') + 'Z' : value);
    if (isNaN(d.getTime())) return new Date().toISOString();
    return d.toISOString();
  } catch (err) {
    return new Date().toISOString();
  }
}
