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
// bold, [anchor](url) is a link and bare http(s) URLs become links.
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

const SITE_HOST = 'medjay.pro';
const MD_LINK = /\[([^\]\n]+)\]\(((?:https?:\/\/|\/)[^\s)]*)\)/g;
const BARE_URL = /\bhttps?:\/\/[^\s<]+/g;

function linkTag(href, text) {
  // href arrives HTML-escaped; it is safe inside a double-quoted attribute.
  const external = /^https?:\/\//i.test(href) && !new RegExp(`^https?://(www\\.)?${SITE_HOST.replace('.', '\\.')}(/|$)`, 'i').test(href);
  return `<a href="${href}"${external ? ' rel="noopener" target="_blank"' : ''}>${text}</a>`;
}

// Turns one escaped paragraph into HTML with links. Links are swapped
// for placeholders first so a bare URL inside [anchor](url) is not
// linked twice.
function linkify(escaped) {
  const tokens = [];
  const hold = (html) => `\u0000${tokens.push(html) - 1}\u0000`;
  let out = escaped.replace(MD_LINK, (_, text, href) => hold(linkTag(href, text)));
  out = out.replace(BARE_URL, (url) => {
    // Leave sentence punctuation after a URL outside the link.
    const m = url.match(/^(.*?)([.,;:!?)\]]*)$/);
    const href = m[1];
    return href ? hold(linkTag(href, href)) + m[2] : url;
  });
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[Number(i)]);
}

export function renderArticleContent(raw) {
  const paragraphs = escapeHtml(raw || '')
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
  return paragraphs
    .map((block) => {
      const html = linkify(block)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\n/g, '<br>');
      return '<p>' + html + '</p>';
    })
    .join('\n      ');
}

// Plain text for meta descriptions: no ** markers, links reduced to
// their anchor text.
export function stripMarkdown(str) {
  return String(str || '')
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
  general: { href: '/courses/', en: 'Free 5-day sales courses', kind: 'Free courses' },
};

export function nextStepFor(article) {
  const audience = isAudience(article && article.audience) ? article.audience : DEFAULT_AUDIENCE;
  if (audience !== 'general') return NEXT_STEPS[audience];
  const slug = String((article && article.slug) || '');
  if (/real-estate|rera|broker|realtor/.test(slug)) {
    return /usa|license/.test(slug) && !/dubai|uae|rera/.test(slug) ? NEXT_STEPS['usa-real-estate'] : NEXT_STEPS['uae-real-estate'];
  }
  return NEXT_STEPS.general;
}
