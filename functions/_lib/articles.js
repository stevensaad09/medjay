// Shared article audience rules. Not a route: exports no onRequest handlers.
//
// Every article has one audience tag (column articles.audience, added by
// migrations/0004_article_audience.sql). /articles/ lists every audience;
// /founders/ lists only 'founders'.

export const AUDIENCES = ['general', 'founders', 'job-seekers'];
export const DEFAULT_AUDIENCE = 'general';

export function isAudience(value) {
  return typeof value === 'string' && AUDIENCES.includes(value);
}

// True when D1 reports that articles.audience does not exist yet, i.e.
// migration 0004 has not been run on this database.
export function isMissingAudienceColumn(err) {
  const msg = String((err && err.message) || err || '');
  return /audience/i.test(msg) && /no such column|no column named/i.test(msg);
}

export const MIGRATION_HINT = 'The audience column is missing. Run migrations/0004_article_audience.sql on D1 first.';

// ---------- article content (Markdown-lite) ----------
// Stored as plain text: blank lines separate paragraphs, **text** is
// bold, a block starting with "## " (or one short, fully bold line) is a
// heading, [anchor](url) is a link, and bare http(s) URLs and
// medjay.pro/... paths become links. Internal links end in a slash.
// Only http(s) URLs and site paths starting with "/" are linked, so a
// javascript: or data: URL can never become a link.

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const INTERNAL_URL = /^(?:https?:\/\/(?:www\.)?medjay\.pro(?=[/?#]|$)|(?=\/(?!\/)))/i;
const MD_LINK = /\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]*)\)/g;
// Works on escaped text, so a URL also ends at an escaped quote or bracket.
const URL_CHARS = '(?:(?!&(?:quot|#39|lt|gt);)[^\\s<\\u0000])+';
const BARE_URL = new RegExp(`\\bhttps?://${URL_CHARS}`, 'g');
const BARE_SITE_PATH = new RegExp(`(^|\\s)(medjay\\.pro/${URL_CHARS})`, 'gi');

// Readable names for site pages: used where the text shows only the URL,
// and for the "Keep reading" list.
const PAGE_LABELS = {
  '/courses/': 'MEDJAY free courses',
  '/courses/advanced/': 'MEDJAY Advanced Courses',
  '/courses/retail-sales-essentials/': 'Retail Sales Essentials: Free 5-Day Course',
  '/courses/counter-sales-essentials/': 'Counter Sales Essentials: Free 5-Day Course',
  '/programs/': 'MEDJAY programs',
  '/programs/uae-real-estate/': 'UAE Real Estate Sales Training',
  '/programs/uae-real-estate-video/': 'UAE Self-Study video edition',
  '/programs/uae-beginner-kit-video/': 'UAE Beginner Kit video course',
  '/programs/uae-real-estate-enterprise/': 'Enterprise Brokerage Program, UAE Edition',
  '/programs/usa-real-estate/': 'USA Real Estate Self-Study Edition',
  '/programs/usa-real-estate-video/': 'USA Self-Study video edition',
  '/programs/usa-real-estate-enterprise/': 'Enterprise Brokerage Program',
  '/programs/rak-real-estate-enterprise/': 'Real Estate Brokerage Training Program (Ras Al Khaimah)',
  '/programs/selling-to-contractors/': 'Selling to Contractors: Sales Training',
  '/founders/first-customer/': 'First Customer: free 10-day course for founders',
  '/job-seekers/first-job/': 'Your First Job in the UAE: free 5-day course',
  '/job-seekers/first-90-days/': 'Got the Job? Your First 90 Days',
  '/job-seekers/rate-your-cv/': 'Rate your CV for free',
};

// Adds the trailing slash to a URL's path, before any ?query or #hash.
// File paths (/files/guide.pdf) stay as they are.
function withTrailingSlash(url) {
  const [, path, rest] = url.match(/^([^?#]*)(.*)$/);
  return path.endsWith('/') || /\/[^/]+\.[a-z0-9]+$/i.test(path.replace(INTERNAL_URL, '')) ? url : `${path}/${rest}`;
}

// Site path of an internal URL without query or hash ("/courses/"), or
// null for an external one.
function sitePath(url) {
  if (!INTERNAL_URL.test(url)) return null;
  return withTrailingSlash(url).replace(INTERNAL_URL, '').replace(/[?#].*$/, '');
}

// Name of a site page, or null when unknown. titles: { slug: title } of
// the published articles.
function pageLabel(path, titles) {
  if (Object.hasOwn(PAGE_LABELS, path)) return PAGE_LABELS[path];
  const m = path.match(/^\/articles\/([^/]+)\/$/);
  return m && Object.hasOwn(titles, m[1]) ? titles[m[1]] : null;
}

function unescapeHtml(str) {
  return str.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}

// href and text arrive HTML-escaped.
function linkTag(escapedHref, text, titles) {
  const url = unescapeHtml(escapedHref);
  const path = sitePath(url);
  if (path === null) {
    const external = /^(?:https?:)?\/\//i.test(url);
    return `<a href="${escapedHref}"${external ? ' rel="noopener" target="_blank"' : ''}>${text}</a>`;
  }
  const isUrlText = /^(?:https?:\/\/)?(?:www\.)?medjay\.pro(?:\/\S*)?$/i.test(text);
  const label = isUrlText ? pageLabel(path, titles) : null;
  return `<a href="${escapeHtml(withTrailingSlash(url))}">${label ? escapeHtml(label) : text}</a>`;
}

const bold = (text) => text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

// Turns one escaped paragraph into HTML with links. Links are swapped
// for placeholders first so a bare URL inside [anchor](url) is not
// linked twice.
function linkify(escaped, titles) {
  const tokens = [];
  const hold = (html) => `\u0000${tokens.push(html) - 1}\u0000`;
  // Leaves sentence punctuation and ** after a bare URL outside the link.
  const bare = (url, scheme = '') => {
    const [, href, after] = url.match(/^(.*?)([.,;:!?)\]*]*)$/);
    return hold(linkTag(scheme + href, href, titles)) + after;
  };
  const out = escaped
    .replace(MD_LINK, (_, text, href) => hold(linkTag(href, bold(text), titles)))
    .replace(BARE_URL, (url) => bare(url))
    .replace(BARE_SITE_PATH, (_, before, url) => before + bare(url, 'https://'));
  return { out, restore: (html) => html.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[Number(i)]) };
}

function renderInline(escaped, titles) {
  const { out, restore } = linkify(escaped, titles);
  return restore(bold(out).replace(/\n/g, '<br>'));
}

// The heading text of a raw block that is one short, fully bold line
// (how older articles mark their sections), or null. Bold quotes and
// fill-in templates ("**[Job title] | [proof]**") are not headings.
const BOLD_HEADING_MAX = 90;
function boldHeading(block) {
  const m = block.match(/^\*\*([^\n]+)\*\*$/);
  if (!m || m[1].includes('**')) return null;
  const text = m[1].trim();
  if (!text || text.length > BOLD_HEADING_MAX || /^["'“”‘’«„[]/.test(text)) return null;
  return text.replace(/([^.])\.$/, '$1');
}

// For comparing a paragraph with the title: ignores ** and # markers,
// quote style, case, spacing and a final period.
function comparable(str) {
  return String(str || '')
    .replace(/^#+\s+/, '')
    .replace(/\*\*/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.$/, '')
    .toLowerCase();
}

// Titles before migrations/0008_article_seo.sql. The stored content of
// most articles still opens with the old title as its first paragraph.
export const FORMER_TITLES = {
  'how-to-write-a-cv-that-gets-interviews-uae': 'How to Write a CV That Gets Interviews in the UAE',
  'job-application-emails-that-get-replies': 'Job Application Emails That Get Replies (With Templates)',
  'fix-your-linkedin-profile-before-you-apply': 'Fix Your LinkedIn Profile Before You Apply',
  'real-estate-sales-training-usa-after-license': 'Real Estate Sales Training in the USA: What to Learn After You Get Licensed',
  'sales-training-real-estate-brokers-uae-buyers-guide': 'Sales Training for Real Estate Brokers in the UAE: A Buyer\'s Guide',
  'real-estate-sales-training-dubai-after-rera': 'Real Estate Sales Training in Dubai: What New Brokers Need After the RERA Exam',
  'first-month-at-work-how-to-prove-yourself': 'Your First Month at Work: How to Prove Yourself Without Burning Out',
  'first-week-at-work-how-to-settle-in': 'Your First Week at Work: How to Settle In and Earn Trust',
  'first-day-at-work-what-to-do': 'Your First Day at Work: What to Do (and What Not to Do)',
  'the-most-dangerous-words-in-sales': 'The Most Dangerous Words in Sales',
  'batman-or-superman': 'Batman or Superman?',
};

// title: the article's title, or a list of its current and former titles.
// A first paragraph that only repeats one is left out because the page's
// H1 already shows it.
// titles: { slug: title } of published articles, for link labels.
export function renderArticleContent(raw, { title = '', titles = {} } = {}) {
  const blocks = String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
  const known = [].concat(title).filter(Boolean).map(comparable);
  if (blocks.length && known.includes(comparable(blocks[0]))) blocks.shift();

  const inline = (text) => renderInline(escapeHtml(text), titles);
  return blocks
    .map((block) => {
      const md = block.match(/^## +([^\n]+)(?:\n([\s\S]+))?$/);
      if (md) {
        // Text directly under a "## " line is its own paragraph.
        const heading = `<h2>${inline(md[1].trim().replace(/^\*\*([^*]+)\*\*$/, '$1'))}</h2>`;
        return md[2] ? `${heading}\n      <p>${inline(md[2].trim())}</p>` : heading;
      }
      const heading = boldHeading(block);
      return heading ? `<h2>${inline(heading)}</h2>` : `<p>${inline(block)}</p>`;
    })
    .join('\n      ');
}

// ---------- "Keep reading" ----------
// Extra internal links per article, shown between the body and Related.
const KEEP_READING = {
  'how-to-write-a-cv-that-gets-interviews-uae': ['/job-seekers/rate-your-cv/', '/job-seekers/first-job/'],
  'job-application-emails-that-get-replies': ['/articles/how-to-write-a-cv-that-gets-interviews-uae/', '/job-seekers/first-job/'],
  'fix-your-linkedin-profile-before-you-apply': ['/articles/how-to-write-a-cv-that-gets-interviews-uae/', '/job-seekers/first-job/'],
  'first-day-at-work-what-to-do': ['/job-seekers/first-90-days/', '/courses/retail-sales-essentials/', '/courses/counter-sales-essentials/'],
  'first-week-at-work-how-to-settle-in': ['/job-seekers/first-90-days/', '/articles/first-day-at-work-what-to-do/'],
  'first-month-at-work-how-to-prove-yourself': ['/job-seekers/first-90-days/', '/articles/first-week-at-work-how-to-settle-in/'],
  'real-estate-sales-training-usa-after-license': ['/articles/what-happens-after-you-get-your-real-estate-license/', '/articles/real-estate-objection-handling/', '/programs/usa-real-estate/'],
  'what-happens-after-you-get-your-real-estate-license': ['/articles/real-estate-sales-training-usa-after-license/', '/articles/real-estate-objection-handling/', '/programs/usa-real-estate/'],
  'sales-training-real-estate-brokers-uae-buyers-guide': ['/articles/real-estate-sales-training-dubai-after-rera/', '/programs/rak-real-estate-enterprise/', '/articles/real-estate-training-ras-al-khaimah/'],
  'real-estate-sales-training-dubai-after-rera': ['/articles/sales-training-real-estate-brokers-uae-buyers-guide/', '/articles/how-to-become-a-real-estate-agent-in-dubai/'],
  'how-to-become-a-real-estate-agent-in-dubai': ['/articles/real-estate-sales-training-dubai-after-rera/', '/programs/uae-real-estate/'],
  'the-most-dangerous-words-in-sales': ['/courses/retail-sales-essentials/'],
  'how-to-sell-to-contractors': ['/programs/selling-to-contractors/', '/courses/counter-sales-essentials/', '/articles/real-estate-objection-handling/'],
  'real-estate-objection-handling': ['/articles/how-to-sell-to-contractors/'],
  'real-estate-training-ras-al-khaimah': ['/programs/rak-real-estate-enterprise/', '/articles/sales-training-real-estate-brokers-uae-buyers-guide/', '/articles/real-estate-sales-training-dubai-after-rera/'],
};

// [{ href, label }] for an article, without pages already linked in
// shownHtml (the rendered body and Related block) and without articles
// that are not published (no title in titles).
export function keepReadingFor(slug, shownHtml, titles = {}) {
  const shown = new Set([...shownHtml.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => sitePath(unescapeHtml(m[1]))));
  return (Object.hasOwn(KEEP_READING, slug) ? KEEP_READING[slug] : [])
    .filter((href) => !shown.has(href))
    .map((href) => ({ href, label: pageLabel(href, titles) }))
    .filter((item) => item.label);
}

// Plain text for meta descriptions: no ** or ## markers, links reduced
// to their anchor text.
export function stripMarkdown(str) {
  return String(str || '')
    .replace(/^## +/gm, '')
    .replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]*)\)/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---------- dates ----------
export function parseDbDate(value) {
  if (!value) return null;
  const s = String(value);
  const d = new Date(/\s/.test(s) && !s.includes('T') ? s.replace(' ', 'T') + 'Z' : s);
  return isNaN(d.getTime()) ? null : d;
}
export function formatArticleDate(value, lang = 'en') {
  const d = parseDbDate(value);
  if (!d) return String(value || '');
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}
export function isoDate(value) {
  const d = parseDbDate(value);
  return d ? d.toISOString() : '';
}

// ---------- "next step" after an article ----------
// The free course or program that matches an article: by audience tag,
// then (for general articles) by topic words in the slug.
const NEXT_STEPS = {
  'job-seekers': { href: '/job-seekers/first-job/', en: 'Your First Job in the UAE: free 5-day course', kind: 'Free course' },
  founders: { href: '/founders/first-customer/', en: 'First Customer: free 10-day course for founders', kind: 'Free course' },
  'uae-real-estate': { href: '/programs/uae-real-estate/', en: 'UAE Real Estate Sales Training for New Brokers', kind: 'Program' },
  'usa-real-estate': { href: '/programs/usa-real-estate/', en: 'USA Real Estate Self-Study Edition', kind: 'Program' },
  contractors: { href: '/programs/selling-to-contractors/', en: 'Selling to Contractors: sales training for distribution teams', kind: 'Program' },
  rak: { href: '/programs/rak-real-estate-enterprise/', en: 'Enterprise Brokerage Program: RAK Edition', kind: 'Program' },
  general: { href: '/courses/', en: 'Free 5-day sales courses', kind: 'Free courses' },
};

export function nextStepFor(article) {
  const audience = isAudience(article && article.audience) ? article.audience : DEFAULT_AUDIENCE;
  if (audience !== 'general') return NEXT_STEPS[audience];
  const slug = String((article && article.slug) || '');
  if (slug.includes('contractor')) return NEXT_STEPS.contractors;
  if (slug.includes('ras-al-khaimah')) return NEXT_STEPS.rak;
  if (/real-estate|rera|broker|realtor/.test(slug)) {
    return /usa|license/.test(slug) && !/dubai|uae|rera/.test(slug) ? NEXT_STEPS['usa-real-estate'] : NEXT_STEPS['uae-real-estate'];
  }
  return NEXT_STEPS.general;
}
