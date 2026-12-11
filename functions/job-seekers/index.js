// Cloudflare Pages Function
// Handles GET /job-seekers/
// Serves the static page with its article list rendered server-side
// (see functions/_lib/article-list.js).

import { serveWithArticleList } from '../_lib/article-list.js';

export function onRequestGet(context) {
  return serveWithArticleList(context, { audience: 'job-seekers', lang: 'en' });
}
