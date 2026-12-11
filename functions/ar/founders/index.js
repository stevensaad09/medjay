// Cloudflare Pages Function
// Handles GET /ar/founders/
// Serves the static page with its article list rendered server-side
// (see functions/_lib/article-list.js).

import { serveWithArticleList } from '../../_lib/article-list.js';

export function onRequestGet(context) {
  return serveWithArticleList(context, { audience: 'founders', lang: 'ar', gridId: 'founder-articles-grid', reveal: 'founder-articles', max: 6, hideWhenEmpty: true });
}
