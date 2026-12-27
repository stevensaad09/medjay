// Arabic version, Phase 1 (Steven, 8 Dec 2026): all 8 money pages —
// Arabic homepage, founder info page, and the 6 program sales pages.
// Phase 2 (Steven, 8 Dec 2026): the 10 job-seeker pages — job-seekers
// index, First Job landing, the 5 First Job day pages, and the 3
// job-seeker articles (static twins of the DB-rendered English articles).
// Phase 3 (Steven, 8 Dec 2026): the 8 remaining sales pages — USA
// self-study, USA video, USA enterprise, Contractors, Advanced Courses,
// Books, Founders, First Customer landing (landing only; its 10 day
// pages stay in Phase 5). The interest form (#request, Turnstile +
// /api/program-interest) is kept translated on the 4 pages whose
// English source has it (USA x3 + Contractors).
// Phase 4 (Steven, 8 Dec 2026): the 10 remaining articles — 5
// real-estate, 3 first-days-at-work, 2 sales (ids 1-10; Phase 2 did
// ids 11-13). Articles have no buy buttons, so no honesty notice;
// paid-product links carry an English-language note before them.
// Phase 5 (Steven, 8 Dec 2026): all 76 course-content pages in one PR
// (his call, overriding the plan's course-by-course gate) — 11 Level 1
// course landings + 55 day pages + 10 First Customer day pages. Course
// names stay in English; exam / PDF / video links are kept with a plain
// note that they are in English; the licence disclaimer is translated
// in full wherever the source has one (it appears in none of these 76
// sources — checked by every translator).
// The CV rater is English-only: the Arabic hub says so before its link.
// No download list exists on any day page (the free day PDFs belong to
// Phase 5), so no English-PDF label was invented for them.
// Pure Egyptian, Rule 1 terms stay in English and are explained, never
// literally translated. No PDF work.
// Identity (Steven, 16 Dec 2026): the Arabic site carries the same
// oxblood / ivory / deep antique gold identity as the English site. It
// links the shared /assets/tokens.css, defines no palette of its own and
// mirrors each English twin's dark-first / ivory-first split (enforced
// below and in tests/identity-tokens.test.js).
// Sales pages carry the honesty notice before the first buy button.
// The العربية toggle is live on English pages since launch (Steven,
// 9 Dec 2026): every English twin carries the toggle to its Arabic twin.
// Pages with no Arabic twin carry no toggle.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { onRequestGet as sitemap } from '../functions/sitemap.xml.js';
import siteSeo from '../functions/_data/site-seo.json' with { type: 'json' };

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const AR = [
  // Arabic articles index (26 Dec 2026).
  { file: 'ar/articles/index.html', url: 'https://medjay.pro/ar/articles/', en: 'articles/index.html', enUrl: 'https://medjay.pro/articles/' },
  { file: 'ar/index.html', url: 'https://medjay.pro/ar/', en: 'index.html', enUrl: 'https://medjay.pro/' },
  { file: 'ar/info/stevensaad/index.html', url: 'https://medjay.pro/ar/info/stevensaad/', en: 'info/stevensaad/index.html', enUrl: 'https://medjay.pro/info/stevensaad/' },
  { file: 'ar/programs/index.html', url: 'https://medjay.pro/ar/programs/', en: 'programs/index.html', enUrl: 'https://medjay.pro/programs/', sales: true, prices: ['$497', '$597', 'AED 1,274', 'AED 1,642', 'AED 10,000', '$4,900', '$7,900', '$12,900', '$29', '$39'] },
  { file: 'ar/programs/uae-real-estate/index.html', url: 'https://medjay.pro/ar/programs/uae-real-estate/', en: 'programs/uae-real-estate/index.html', enUrl: 'https://medjay.pro/programs/uae-real-estate/', sales: true, prices: ['AED 1,274', 'AED 1,642', '$597', '$497', '$347', '$447'] },
  { file: 'ar/programs/uae-real-estate-video/index.html', url: 'https://medjay.pro/ar/programs/uae-real-estate-video/', en: 'programs/uae-real-estate-video/index.html', enUrl: 'https://medjay.pro/programs/uae-real-estate-video/', sales: true, prices: ['$597', 'AED 2,192', 'AED 1,274', 'AED 1,642'] },
  { file: 'ar/programs/uae-beginner-kit-video/index.html', url: 'https://medjay.pro/ar/programs/uae-beginner-kit-video/', en: 'programs/uae-beginner-kit-video/index.html', enUrl: 'https://medjay.pro/programs/uae-beginner-kit-video/', sales: true, prices: ['$497', 'AED 1,825', 'AED 1,642'] },
  { file: 'ar/programs/uae-real-estate-enterprise/index.html', url: 'https://medjay.pro/ar/programs/uae-real-estate-enterprise/', en: 'programs/uae-real-estate-enterprise/index.html', enUrl: 'https://medjay.pro/programs/uae-real-estate-enterprise/', sales: true, prices: ['AED 17,995', 'AED 29,013', 'AED 47,375', '$4,900', '$7,900', '$12,900'] },
  { file: 'ar/programs/rak-real-estate-enterprise/index.html', url: 'https://medjay.pro/ar/programs/rak-real-estate-enterprise/', en: 'programs/rak-real-estate-enterprise/index.html', enUrl: 'https://medjay.pro/programs/rak-real-estate-enterprise/', sales: true, prices: ['AED 10,000', '$2,723'] },
  { file: 'ar/job-seekers/index.html', url: 'https://medjay.pro/ar/job-seekers/', en: 'job-seekers/index.html', enUrl: 'https://medjay.pro/job-seekers/' },
  { file: 'ar/job-seekers/first-job/index.html', url: 'https://medjay.pro/ar/job-seekers/first-job/', en: 'job-seekers/first-job/index.html', enUrl: 'https://medjay.pro/job-seekers/first-job/' },
  { file: 'ar/job-seekers/first-job/day-1/index.html', url: 'https://medjay.pro/ar/job-seekers/first-job/day-1/', en: 'job-seekers/first-job/day-1/index.html', enUrl: 'https://medjay.pro/job-seekers/first-job/day-1/' },
  { file: 'ar/job-seekers/first-job/day-2/index.html', url: 'https://medjay.pro/ar/job-seekers/first-job/day-2/', en: 'job-seekers/first-job/day-2/index.html', enUrl: 'https://medjay.pro/job-seekers/first-job/day-2/' },
  { file: 'ar/job-seekers/first-job/day-3/index.html', url: 'https://medjay.pro/ar/job-seekers/first-job/day-3/', en: 'job-seekers/first-job/day-3/index.html', enUrl: 'https://medjay.pro/job-seekers/first-job/day-3/' },
  { file: 'ar/job-seekers/first-job/day-4/index.html', url: 'https://medjay.pro/ar/job-seekers/first-job/day-4/', en: 'job-seekers/first-job/day-4/index.html', enUrl: 'https://medjay.pro/job-seekers/first-job/day-4/' },
  { file: 'ar/job-seekers/first-job/day-5/index.html', url: 'https://medjay.pro/ar/job-seekers/first-job/day-5/', en: 'job-seekers/first-job/day-5/index.html', enUrl: 'https://medjay.pro/job-seekers/first-job/day-5/' },
  // Egypt pages (Steven, 21 Dec 2026): Arabic-only, no English twin.
  // They replaced the 3 Arabic USA pages; English USA pages stay live
  // with no Arabic toggle.
  { file: 'ar/programs/egypt-real-estate/index.html', url: 'https://medjay.pro/ar/programs/egypt-real-estate/', en: null, enUrl: null, sales: true, prices: ['3,499 جنيه', '4,999 جنيه'] },
  { file: 'ar/programs/egypt-real-estate-enterprise/index.html', url: 'https://medjay.pro/ar/programs/egypt-real-estate-enterprise/', en: null, enUrl: null, sales: true, prices: ['9,999 جنيه', '49,999 جنيه', '89,999 جنيه', '149,999 جنيه', '249,999 جنيه'] },
  { file: 'ar/programs/selling-to-contractors/index.html', url: 'https://medjay.pro/ar/programs/selling-to-contractors/', en: 'programs/selling-to-contractors/index.html', enUrl: 'https://medjay.pro/programs/selling-to-contractors/', sales: true, prices: ['$3,900', '$9,900', '$24,900', '$120'] },
  { file: 'ar/courses/advanced/index.html', url: 'https://medjay.pro/ar/courses/advanced/', en: 'courses/advanced/index.html', enUrl: 'https://medjay.pro/courses/advanced/', sales: true, prices: ['$29', '$39'] },
  { file: 'ar/books/index.html', url: 'https://medjay.pro/ar/books/', en: 'books/index.html', enUrl: 'https://medjay.pro/books/', sales: true, prices: ['$9.99', '$70', '$65'] },
  { file: 'ar/founders/index.html', url: 'https://medjay.pro/ar/founders/', en: 'founders/index.html', enUrl: 'https://medjay.pro/founders/' },
  { file: 'ar/founders/first-customer/index.html', url: 'https://medjay.pro/ar/founders/first-customer/', en: 'founders/first-customer/index.html', enUrl: 'https://medjay.pro/founders/first-customer/' },
  { file: 'ar/courses/area-manager-essentials/index.html', url: 'https://medjay.pro/ar/courses/area-manager-essentials/', en: 'courses/area-manager-essentials/index.html', enUrl: 'https://medjay.pro/courses/area-manager-essentials/' },
  { file: 'ar/courses/area-manager-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/area-manager-essentials/day-1/', en: 'courses/area-manager-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/area-manager-essentials/day-1/' },
  { file: 'ar/courses/area-manager-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/area-manager-essentials/day-2/', en: 'courses/area-manager-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/area-manager-essentials/day-2/' },
  { file: 'ar/courses/area-manager-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/area-manager-essentials/day-3/', en: 'courses/area-manager-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/area-manager-essentials/day-3/' },
  { file: 'ar/courses/area-manager-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/area-manager-essentials/day-4/', en: 'courses/area-manager-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/area-manager-essentials/day-4/' },
  { file: 'ar/courses/area-manager-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/area-manager-essentials/day-5/', en: 'courses/area-manager-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/area-manager-essentials/day-5/' },
  { file: 'ar/courses/assistant-manager-essentials/index.html', url: 'https://medjay.pro/ar/courses/assistant-manager-essentials/', en: 'courses/assistant-manager-essentials/index.html', enUrl: 'https://medjay.pro/courses/assistant-manager-essentials/' },
  { file: 'ar/courses/assistant-manager-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/assistant-manager-essentials/day-1/', en: 'courses/assistant-manager-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/assistant-manager-essentials/day-1/' },
  { file: 'ar/courses/assistant-manager-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/assistant-manager-essentials/day-2/', en: 'courses/assistant-manager-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/assistant-manager-essentials/day-2/' },
  { file: 'ar/courses/assistant-manager-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/assistant-manager-essentials/day-3/', en: 'courses/assistant-manager-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/assistant-manager-essentials/day-3/' },
  { file: 'ar/courses/assistant-manager-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/assistant-manager-essentials/day-4/', en: 'courses/assistant-manager-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/assistant-manager-essentials/day-4/' },
  { file: 'ar/courses/assistant-manager-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/assistant-manager-essentials/day-5/', en: 'courses/assistant-manager-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/assistant-manager-essentials/day-5/' },
  { file: 'ar/courses/b2b-sales-essentials/index.html', url: 'https://medjay.pro/ar/courses/b2b-sales-essentials/', en: 'courses/b2b-sales-essentials/index.html', enUrl: 'https://medjay.pro/courses/b2b-sales-essentials/' },
  { file: 'ar/courses/b2b-sales-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/b2b-sales-essentials/day-1/', en: 'courses/b2b-sales-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/b2b-sales-essentials/day-1/' },
  { file: 'ar/courses/b2b-sales-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/b2b-sales-essentials/day-2/', en: 'courses/b2b-sales-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/b2b-sales-essentials/day-2/' },
  { file: 'ar/courses/b2b-sales-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/b2b-sales-essentials/day-3/', en: 'courses/b2b-sales-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/b2b-sales-essentials/day-3/' },
  { file: 'ar/courses/b2b-sales-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/b2b-sales-essentials/day-4/', en: 'courses/b2b-sales-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/b2b-sales-essentials/day-4/' },
  { file: 'ar/courses/b2b-sales-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/b2b-sales-essentials/day-5/', en: 'courses/b2b-sales-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/b2b-sales-essentials/day-5/' },
  { file: 'ar/courses/call-center-essentials/index.html', url: 'https://medjay.pro/ar/courses/call-center-essentials/', en: 'courses/call-center-essentials/index.html', enUrl: 'https://medjay.pro/courses/call-center-essentials/' },
  { file: 'ar/courses/call-center-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/call-center-essentials/day-1/', en: 'courses/call-center-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/call-center-essentials/day-1/' },
  { file: 'ar/courses/call-center-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/call-center-essentials/day-2/', en: 'courses/call-center-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/call-center-essentials/day-2/' },
  { file: 'ar/courses/call-center-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/call-center-essentials/day-3/', en: 'courses/call-center-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/call-center-essentials/day-3/' },
  { file: 'ar/courses/call-center-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/call-center-essentials/day-4/', en: 'courses/call-center-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/call-center-essentials/day-4/' },
  { file: 'ar/courses/call-center-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/call-center-essentials/day-5/', en: 'courses/call-center-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/call-center-essentials/day-5/' },
  { file: 'ar/courses/counter-sales-essentials/index.html', url: 'https://medjay.pro/ar/courses/counter-sales-essentials/', en: 'courses/counter-sales-essentials/index.html', enUrl: 'https://medjay.pro/courses/counter-sales-essentials/' },
  { file: 'ar/courses/counter-sales-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/counter-sales-essentials/day-1/', en: 'courses/counter-sales-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/counter-sales-essentials/day-1/' },
  { file: 'ar/courses/counter-sales-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/counter-sales-essentials/day-2/', en: 'courses/counter-sales-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/counter-sales-essentials/day-2/' },
  { file: 'ar/courses/counter-sales-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/counter-sales-essentials/day-3/', en: 'courses/counter-sales-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/counter-sales-essentials/day-3/' },
  { file: 'ar/courses/counter-sales-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/counter-sales-essentials/day-4/', en: 'courses/counter-sales-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/counter-sales-essentials/day-4/' },
  { file: 'ar/courses/counter-sales-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/counter-sales-essentials/day-5/', en: 'courses/counter-sales-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/counter-sales-essentials/day-5/' },
  { file: 'ar/courses/customer-service-essentials/index.html', url: 'https://medjay.pro/ar/courses/customer-service-essentials/', en: 'courses/customer-service-essentials/index.html', enUrl: 'https://medjay.pro/courses/customer-service-essentials/' },
  { file: 'ar/courses/customer-service-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/customer-service-essentials/day-1/', en: 'courses/customer-service-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/customer-service-essentials/day-1/' },
  { file: 'ar/courses/customer-service-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/customer-service-essentials/day-2/', en: 'courses/customer-service-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/customer-service-essentials/day-2/' },
  { file: 'ar/courses/customer-service-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/customer-service-essentials/day-3/', en: 'courses/customer-service-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/customer-service-essentials/day-3/' },
  { file: 'ar/courses/customer-service-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/customer-service-essentials/day-4/', en: 'courses/customer-service-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/customer-service-essentials/day-4/' },
  { file: 'ar/courses/customer-service-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/customer-service-essentials/day-5/', en: 'courses/customer-service-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/customer-service-essentials/day-5/' },
  { file: 'ar/courses/retail-sales-essentials/index.html', url: 'https://medjay.pro/ar/courses/retail-sales-essentials/', en: 'courses/retail-sales-essentials/index.html', enUrl: 'https://medjay.pro/courses/retail-sales-essentials/' },
  { file: 'ar/courses/retail-sales-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/retail-sales-essentials/day-1/', en: 'courses/retail-sales-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/retail-sales-essentials/day-1/' },
  { file: 'ar/courses/retail-sales-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/retail-sales-essentials/day-2/', en: 'courses/retail-sales-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/retail-sales-essentials/day-2/' },
  { file: 'ar/courses/retail-sales-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/retail-sales-essentials/day-3/', en: 'courses/retail-sales-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/retail-sales-essentials/day-3/' },
  { file: 'ar/courses/retail-sales-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/retail-sales-essentials/day-4/', en: 'courses/retail-sales-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/retail-sales-essentials/day-4/' },
  { file: 'ar/courses/retail-sales-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/retail-sales-essentials/day-5/', en: 'courses/retail-sales-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/retail-sales-essentials/day-5/' },
  { file: 'ar/courses/sales-manager-essentials/index.html', url: 'https://medjay.pro/ar/courses/sales-manager-essentials/', en: 'courses/sales-manager-essentials/index.html', enUrl: 'https://medjay.pro/courses/sales-manager-essentials/' },
  { file: 'ar/courses/sales-manager-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/sales-manager-essentials/day-1/', en: 'courses/sales-manager-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/sales-manager-essentials/day-1/' },
  { file: 'ar/courses/sales-manager-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/sales-manager-essentials/day-2/', en: 'courses/sales-manager-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/sales-manager-essentials/day-2/' },
  { file: 'ar/courses/sales-manager-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/sales-manager-essentials/day-3/', en: 'courses/sales-manager-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/sales-manager-essentials/day-3/' },
  { file: 'ar/courses/sales-manager-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/sales-manager-essentials/day-4/', en: 'courses/sales-manager-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/sales-manager-essentials/day-4/' },
  { file: 'ar/courses/sales-manager-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/sales-manager-essentials/day-5/', en: 'courses/sales-manager-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/sales-manager-essentials/day-5/' },
  { file: 'ar/courses/store-manager-essentials/index.html', url: 'https://medjay.pro/ar/courses/store-manager-essentials/', en: 'courses/store-manager-essentials/index.html', enUrl: 'https://medjay.pro/courses/store-manager-essentials/' },
  { file: 'ar/courses/store-manager-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/store-manager-essentials/day-1/', en: 'courses/store-manager-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/store-manager-essentials/day-1/' },
  { file: 'ar/courses/store-manager-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/store-manager-essentials/day-2/', en: 'courses/store-manager-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/store-manager-essentials/day-2/' },
  { file: 'ar/courses/store-manager-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/store-manager-essentials/day-3/', en: 'courses/store-manager-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/store-manager-essentials/day-3/' },
  { file: 'ar/courses/store-manager-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/store-manager-essentials/day-4/', en: 'courses/store-manager-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/store-manager-essentials/day-4/' },
  { file: 'ar/courses/store-manager-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/store-manager-essentials/day-5/', en: 'courses/store-manager-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/store-manager-essentials/day-5/' },
  { file: 'ar/courses/team-leader-essentials/index.html', url: 'https://medjay.pro/ar/courses/team-leader-essentials/', en: 'courses/team-leader-essentials/index.html', enUrl: 'https://medjay.pro/courses/team-leader-essentials/' },
  { file: 'ar/courses/team-leader-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/team-leader-essentials/day-1/', en: 'courses/team-leader-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/team-leader-essentials/day-1/' },
  { file: 'ar/courses/team-leader-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/team-leader-essentials/day-2/', en: 'courses/team-leader-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/team-leader-essentials/day-2/' },
  { file: 'ar/courses/team-leader-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/team-leader-essentials/day-3/', en: 'courses/team-leader-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/team-leader-essentials/day-3/' },
  { file: 'ar/courses/team-leader-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/team-leader-essentials/day-4/', en: 'courses/team-leader-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/team-leader-essentials/day-4/' },
  { file: 'ar/courses/team-leader-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/team-leader-essentials/day-5/', en: 'courses/team-leader-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/team-leader-essentials/day-5/' },
  { file: 'ar/courses/tele-sales-essentials/index.html', url: 'https://medjay.pro/ar/courses/tele-sales-essentials/', en: 'courses/tele-sales-essentials/index.html', enUrl: 'https://medjay.pro/courses/tele-sales-essentials/' },
  { file: 'ar/courses/tele-sales-essentials/day-1/index.html', url: 'https://medjay.pro/ar/courses/tele-sales-essentials/day-1/', en: 'courses/tele-sales-essentials/day-1/index.html', enUrl: 'https://medjay.pro/courses/tele-sales-essentials/day-1/' },
  { file: 'ar/courses/tele-sales-essentials/day-2/index.html', url: 'https://medjay.pro/ar/courses/tele-sales-essentials/day-2/', en: 'courses/tele-sales-essentials/day-2/index.html', enUrl: 'https://medjay.pro/courses/tele-sales-essentials/day-2/' },
  { file: 'ar/courses/tele-sales-essentials/day-3/index.html', url: 'https://medjay.pro/ar/courses/tele-sales-essentials/day-3/', en: 'courses/tele-sales-essentials/day-3/index.html', enUrl: 'https://medjay.pro/courses/tele-sales-essentials/day-3/' },
  { file: 'ar/courses/tele-sales-essentials/day-4/index.html', url: 'https://medjay.pro/ar/courses/tele-sales-essentials/day-4/', en: 'courses/tele-sales-essentials/day-4/index.html', enUrl: 'https://medjay.pro/courses/tele-sales-essentials/day-4/' },
  { file: 'ar/courses/tele-sales-essentials/day-5/index.html', url: 'https://medjay.pro/ar/courses/tele-sales-essentials/day-5/', en: 'courses/tele-sales-essentials/day-5/index.html', enUrl: 'https://medjay.pro/courses/tele-sales-essentials/day-5/' },
  { file: 'ar/founders/first-customer/day-1/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-1/', en: 'founders/first-customer/day-1/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-1/' },
  { file: 'ar/founders/first-customer/day-2/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-2/', en: 'founders/first-customer/day-2/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-2/' },
  { file: 'ar/founders/first-customer/day-3/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-3/', en: 'founders/first-customer/day-3/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-3/' },
  { file: 'ar/founders/first-customer/day-4/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-4/', en: 'founders/first-customer/day-4/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-4/' },
  { file: 'ar/founders/first-customer/day-5/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-5/', en: 'founders/first-customer/day-5/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-5/' },
  { file: 'ar/founders/first-customer/day-6/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-6/', en: 'founders/first-customer/day-6/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-6/' },
  { file: 'ar/founders/first-customer/day-7/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-7/', en: 'founders/first-customer/day-7/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-7/' },
  { file: 'ar/founders/first-customer/day-8/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-8/', en: 'founders/first-customer/day-8/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-8/' },
  { file: 'ar/founders/first-customer/day-9/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-9/', en: 'founders/first-customer/day-9/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-9/' },
  { file: 'ar/founders/first-customer/day-10/index.html', url: 'https://medjay.pro/ar/founders/first-customer/day-10/', en: 'founders/first-customer/day-10/index.html', enUrl: 'https://medjay.pro/founders/first-customer/day-10/' },
  // SEO batch 2 (26 Dec 2026): one page per Advanced course.
  ...['retail-sales', 'counter-sales', 'tele-sales', 'b2b-sales', 'customer-service', 'call-center', 'team-leader', 'assistant-manager', 'store-manager', 'area-manager', 'sales-manager'].map((s) => ({
    file: `ar/courses/advanced/${s}-essentials/index.html`, url: `https://medjay.pro/ar/courses/advanced/${s}-essentials/`,
    en: `courses/advanced/${s}-essentials/index.html`, enUrl: `https://medjay.pro/courses/advanced/${s}-essentials/`,
    sales: true, prices: ['$29', '$39'],
  })),
];

// Phase 2 articles: static Arabic twins of the 3 DB-rendered English
// articles. They have no static English twin file (the English page is
// rendered by functions/articles/[slug].js), so they are not in AR above
// and get their own tests below.
const AR_ARTICLES = [
  { file: 'ar/articles/how-to-write-a-cv-that-gets-interviews-uae/index.html', url: 'https://medjay.pro/ar/articles/how-to-write-a-cv-that-gets-interviews-uae/', enUrl: 'https://medjay.pro/articles/how-to-write-a-cv-that-gets-interviews-uae/', id: 11 },
  { file: 'ar/articles/job-application-emails-that-get-replies/index.html', url: 'https://medjay.pro/ar/articles/job-application-emails-that-get-replies/', enUrl: 'https://medjay.pro/articles/job-application-emails-that-get-replies/', id: 12 },
  { file: 'ar/articles/fix-your-linkedin-profile-before-you-apply/index.html', url: 'https://medjay.pro/ar/articles/fix-your-linkedin-profile-before-you-apply/', enUrl: 'https://medjay.pro/articles/fix-your-linkedin-profile-before-you-apply/', id: 13 },
  { file: 'ar/articles/batman-or-superman/index.html', url: 'https://medjay.pro/ar/articles/batman-or-superman/', enUrl: 'https://medjay.pro/articles/batman-or-superman/', id: 1 },
  { file: 'ar/articles/the-most-dangerous-words-in-sales/index.html', url: 'https://medjay.pro/ar/articles/the-most-dangerous-words-in-sales/', enUrl: 'https://medjay.pro/articles/the-most-dangerous-words-in-sales/', id: 2 },
  { file: 'ar/articles/how-to-become-a-real-estate-agent-in-dubai/index.html', url: 'https://medjay.pro/ar/articles/how-to-become-a-real-estate-agent-in-dubai/', enUrl: 'https://medjay.pro/articles/how-to-become-a-real-estate-agent-in-dubai/', id: 3 },
  { file: 'ar/articles/what-happens-after-you-get-your-real-estate-license/index.html', url: 'https://medjay.pro/ar/articles/what-happens-after-you-get-your-real-estate-license/', enUrl: 'https://medjay.pro/articles/what-happens-after-you-get-your-real-estate-license/', id: 4 },
  { file: 'ar/articles/first-day-at-work-what-to-do/index.html', url: 'https://medjay.pro/ar/articles/first-day-at-work-what-to-do/', enUrl: 'https://medjay.pro/articles/first-day-at-work-what-to-do/', id: 5 },
  { file: 'ar/articles/first-week-at-work-how-to-settle-in/index.html', url: 'https://medjay.pro/ar/articles/first-week-at-work-how-to-settle-in/', enUrl: 'https://medjay.pro/articles/first-week-at-work-how-to-settle-in/', id: 6 },
  { file: 'ar/articles/first-month-at-work-how-to-prove-yourself/index.html', url: 'https://medjay.pro/ar/articles/first-month-at-work-how-to-prove-yourself/', enUrl: 'https://medjay.pro/articles/first-month-at-work-how-to-prove-yourself/', id: 7 },
  { file: 'ar/articles/real-estate-sales-training-dubai-after-rera/index.html', url: 'https://medjay.pro/ar/articles/real-estate-sales-training-dubai-after-rera/', enUrl: 'https://medjay.pro/articles/real-estate-sales-training-dubai-after-rera/', id: 8 },
  { file: 'ar/articles/sales-training-real-estate-brokers-uae-buyers-guide/index.html', url: 'https://medjay.pro/ar/articles/sales-training-real-estate-brokers-uae-buyers-guide/', enUrl: 'https://medjay.pro/articles/sales-training-real-estate-brokers-uae-buyers-guide/', id: 9 },
  { file: 'ar/articles/real-estate-sales-training-usa-after-license/index.html', url: 'https://medjay.pro/ar/articles/real-estate-sales-training-usa-after-license/', enUrl: 'https://medjay.pro/articles/real-estate-sales-training-usa-after-license/', id: 10 },
  // No id: the English twins get their D1 id when they are published, so these pages look it up by slug.
  { file: 'ar/articles/how-to-get-your-first-customer/index.html', url: 'https://medjay.pro/ar/articles/how-to-get-your-first-customer/', enUrl: 'https://medjay.pro/articles/how-to-get-your-first-customer/' },
  { file: 'ar/articles/founder-led-sales-sell-before-you-hire/index.html', url: 'https://medjay.pro/ar/articles/founder-led-sales-sell-before-you-hire/', enUrl: 'https://medjay.pro/articles/founder-led-sales-sell-before-you-hire/' },
  { file: 'ar/articles/real-estate-objection-handling/index.html', url: 'https://medjay.pro/ar/articles/real-estate-objection-handling/', enUrl: 'https://medjay.pro/articles/real-estate-objection-handling/' },
  { file: 'ar/articles/how-to-sell-to-contractors/index.html', url: 'https://medjay.pro/ar/articles/how-to-sell-to-contractors/', enUrl: 'https://medjay.pro/articles/how-to-sell-to-contractors/' },
  { file: 'ar/articles/real-estate-training-ras-al-khaimah/index.html', url: 'https://medjay.pro/ar/articles/real-estate-training-ras-al-khaimah/', enUrl: 'https://medjay.pro/articles/real-estate-training-ras-al-khaimah/' },
];

// The article titles and descriptions Steven approved on 26 Dec 2026 use
// the search term دورة, also in the H1 and in article cards. Only these
// exact strings are exempt from the كورس-not-دورة rule.
const withoutApprovedTitles = (text) => Object.values(siteSeo.arArticles)
  .flatMap((a) => [a.title, a.excerpt])
  .reduce((t, s) => t.split(s).join(' '), text);

// What a browser shows: <template> content, comments, scripts and styles removed.
function visible(html) {
  return html
    .replace(/<template[\s\S]*?<\/template>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
}

// 24 Dec 2026 usability nav, Arabic twin of the English 6-item menu.
// الكورسات is a <button>; links in document order below. Free courses,
// hospitality courses have no Arabic hub, so they link to the English
// pages. Articles: /ar/articles/ since 26 Dec 2026.
const AR_NAV = [
  ['/ar/programs/', 'البرامج'],
  ['/courses/', 'كورسات مجانية'],
  ['/ar/courses/advanced/', 'كورسات متقدمة'],
  ['/hospitality-courses/', 'كورسات فندقية'],
  ['/ar/founders/', 'المؤسسين'],
  ['/ar/job-seekers/', 'الباحثين عن شغل'],
  ['/ar/workshops/', 'الورش'],
  ['/ar/books/', 'الكتب'],
  ['/ar/articles/', 'مقالات'],
  ['/ar/info/stevensaad/', 'عن ستيفن'],
];

for (const p of AR) {
  test(`arabic page exists with rtl head: ${p.file}`, () => {
    assert.ok(existsSync(join(ROOT, p.file)), `${p.file} exists`);
    const h = read(p.file);
    assert.match(h, /<html lang="ar" dir="rtl"( data-theme="light")?>/, 'lang="ar" dir="rtl"');
    assert.ok(h.includes(`<link rel="canonical" href="${p.url}">`), 'canonical is the Arabic URL');
    assert.ok(h.includes(`<meta property="og:url" content="${p.url}">`), 'og:url is the Arabic URL');
    assert.ok(h.includes('<meta property="og:locale" content="ar_EG">'), 'og:locale ar_EG');
    assert.ok(h.includes('"inLanguage": "ar"'), 'JSON-LD inLanguage ar');
    assert.ok(h.includes('<link rel="stylesheet" href="/assets/arabic.css">'), 'arabic.css linked');
    // Dec 2026 blank-screen fix: the 341KB font CSS must NOT be a
    // render-blocking stylesheet (it delayed first paint to ~2.4s on
    // Slow 4G). It is preloaded and applied on load, with a noscript
    // fallback for no-JS browsers.
    assert.ok(h.includes('<link rel="preload" as="style" href="/assets/arabic-fonts.css"'), 'arabic-fonts.css preloaded (non-blocking)');
    assert.ok(h.includes('<noscript><link rel="stylesheet" href="/assets/arabic-fonts.css"></noscript>'), 'fonts fallback without JS');
    // The noscript fallback is the only plain stylesheet link for the
    // fonts file; outside <noscript> it must only ever be preloaded.
    const noNoscript = h.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
    assert.ok(!noNoscript.includes('<link rel="stylesheet" href="/assets/arabic-fonts.css">'), 'fonts CSS is not render-blocking');
    if (p.en) {
      // hreflang pair + x-default, both directions
      assert.ok(h.includes(`<link rel="alternate" hreflang="en" href="${p.enUrl}">`), 'hreflang en');
      assert.ok(h.includes(`<link rel="alternate" hreflang="ar" href="${p.url}">`), 'hreflang ar');
      assert.ok(h.includes(`<link rel="alternate" hreflang="x-default" href="${p.enUrl}">`), 'hreflang x-default');
      // English twin carries the same pair
      const en = read(p.en);
      assert.ok(en.includes(`<link rel="alternate" hreflang="ar" href="${p.url}">`), `${p.en}: hreflang ar`);
      assert.ok(en.includes(`<link rel="alternate" hreflang="en" href="${p.enUrl}">`), `${p.en}: hreflang en`);
    } else {
      // Arabic-only page (Egypt): ar + x-default point at itself, no en.
      assert.ok(h.includes(`<link rel="alternate" hreflang="ar" href="${p.url}">`), 'hreflang ar');
      assert.ok(h.includes(`<link rel="alternate" hreflang="x-default" href="${p.url}">`), 'hreflang x-default is itself');
      assert.ok(!h.includes('hreflang="en"'), 'no hreflang en without an English twin');
    }
  });

  test(`arabic nav menu is the Arabic NAV, toggle outside it: ${p.file}`, () => {
    const h = read(p.file);
    const menus = [...h.matchAll(/<ul class="navlinks navlinks-ar">([\s\S]*?)\n    <\/ul>/g)];
    assert.equal(menus.length, 1, 'one Arabic menu');
    const links = [...menus[0][1].matchAll(/<li><a href="([^"]+)">([^<]+)<\/a><\/li>/g)].map((m) => [m[1], m[2]]);
    assert.deepEqual(links, AR_NAV, 'Arabic menu links');
    // The language toggle sits outside the <ul>, so the English menu test
    // (identical menus) is unaffected, and the Arabic page carries it too.
    if (p.en) {
      assert.ok(h.includes(`<a class="lang-toggle" href="${p.enUrl.replace('https://medjay.pro', '')}" lang="en" hreflang="en">English</a>`), 'toggle to English twin');
    } else {
      assert.ok(!h.includes('class="lang-toggle"'), 'no language toggle without an English twin');
    }
    assert.ok(!h.includes('<ul class="navlinks">'), 'no bare English menu class on the Arabic page');
  });

  test(`arabic page has no forbidden rendering: ${p.file}`, () => {
    const text = visible(read(p.file));
    for (const bad of ['إطار', 'نجمة', 'إطار الفن', 'سمسار', 'سماسرة', 'سمسرة', 'زبون', 'إغلاق الصفقة']) {
      assert.ok(!text.includes(bad), `forbidden rendering present: ${bad}`);
    }
    // SEO batch 2 (Steven, Dec 2026): the search term دورة is allowed in
    // the <title> and the meta tags only. The page itself says كورس.
    const body = withoutApprovedTitles(text).replace(/<title>[^<]*<\/title>/, ' ').replace(/<meta [^>]*>/g, ' ');
    assert.ok(!body.includes('دورة'), 'forbidden rendering present: دورة');
  });

  if (p.sales) {
    test(`sales page carries the honesty notice before the first buy button: ${p.file}`, () => {
      const text = visible(read(p.file));
      const notice = 'مهم تعرف قبل ما تشتري';
      assert.ok(text.includes(notice), 'honesty notice present');
      // The notice must come before any buy / proposal CTA on the page.
      const buyAt = text.search(/اشترِ الآن|اطلب عرض سعر/);
      if (buyAt >= 0) {
        assert.ok(text.indexOf(notice) < buyAt, 'notice precedes the first buy/proposal button');
      }
      // Checkout links (Gumroad / Payhip) are kept, never removed — on
      // pages that have a buy button. The hub has none: its cards link
      // to the program pages, each of which carries its own notice.
      if (buyAt >= 0 && !p.file.includes('egypt')) {
        assert.ok(/gumroad\.com|payhip\.com/i.test(read(p.file)), 'checkout links kept');
      }
      if (p.file.includes('egypt')) {
        // Egypt payment route is unresolved: request form, never a
        // direct-payment claim or checkout link.
        assert.ok(!/gumroad\.com|payhip\.com/i.test(read(p.file)), 'no checkout links on Egypt pages');
        assert.ok(read(p.file).includes('id="interest-form"'), 'request form present');
      }
    });

    test(`sales page prices are unchanged from the English source: ${p.file}`, () => {
      const text = visible(read(p.file));
      for (const price of p.prices) {
        assert.ok(text.includes(price), `price present unchanged: ${price}`);
      }
    });
  } else {
    test(`arabic page has no buy button, so no honesty notice is required: ${p.file}`, () => {
      const h = read(p.file);
      assert.ok(!/gumroad\.com|payhip\.com/i.test(h), 'no checkout links');
      assert.ok(!/اشترِ الآن|Buy Now/i.test(visible(h)), 'no buy button');
    });
  }
}

test('Rule 1: framework A.R.T. stays English with each letter explained in Egyptian', () => {
  const h = visible(read('ar/index.html'));
  assert.ok(h.includes('framework A.R.T.'), 'term stays English: framework A.R.T.');
  assert.ok(h.includes('Acknowledge'), 'A explained');
  assert.ok(h.includes('Reframe'), 'R explained');
  assert.ok(h.includes('Transition'), 'T explained');
  assert.ok(!h.includes('إطار الفن'), 'literal translation forbidden');
  // A.R.T. / A.I.M. / framework never appear as an Arabic term anywhere
  assert.ok(!/إطار/.test(h), 'no إطار anywhere');
});

test('KASU stays English (Steven, 8 Dec 2026): letter + English word + Egyptian meaning on all 76 Phase 5 pages', () => {
  // Same logic as SMART goals: K Knowledge, A Attitude, S Skill,
  // U Upskill — never Arabic-only labels (المعرفة/الاتجاه/المهارة/
  // الهدف الإضافي with no English letter+word). Scoped to the 76
  // Phase 5 pages only; the live First Job day pages, First Customer
  // landing and Contractors page are covered by the follow-up guard
  // below (Dec 2026, fix/ar-kasu-live).
  const phase5 = AR.filter((p) =>
    /^ar\/courses\/[a-z0-9-]+-essentials\/(day-\d+\/)?index\.html$/.test(p.file)
    || /^ar\/founders\/first-customer\/day-\d+\/index\.html$/.test(p.file));
  assert.equal(phase5.length, 76, '76 Phase 5 pages');
  const bare = ['<dt>المعرفة</dt>', '<dt>الاتجاه</dt>', '<dt>المهارة</dt>', '<dt>الهدف الإضافي</dt>',
    '<strong>الهدف الإضافي:</strong>', '<strong>هتتعلم إيه:</strong>', '<strong>اللي هتتعلمه:</strong>',
    '<strong>إيه اللي هتتعلمه:</strong>', '<strong>إزاي هتفكر:</strong>', '<strong>هتفكر إزاي:</strong>'];
  const want = ['K Knowledge', 'A Attitude', 'S Skill', 'U Upskill'];
  const labels = ['المعرفة', 'الاتجاه', 'المهارة', 'الهدف الإضافي'];
  let dls = 0;
  for (const p of phase5) {
    const h = read(p.file);
    for (const b of bare) {
      assert.ok(!h.includes(b), `${p.file}: bare Arabic-only KASU label: ${b}`);
    }
    const blocks = [...h.matchAll(/<dl class="kasu">([\s\S]*?)<\/dl>/g)];
    dls += blocks.length;
    for (const [, body] of blocks) {
      const dts = [...body.matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) => m[1]);
      assert.equal(dts.length, 4, `${p.file}: kasu block has 4 rows`);
      dts.forEach((dt, i) => {
        assert.ok(dt.includes(`<span dir="ltr">${want[i]}</span>`), `${p.file}: row ${i + 1} carries ${want[i]}`);
        assert.ok(dt.includes(labels[i]), `${p.file}: row ${i + 1} carries ${labels[i]}`);
      });
    }
    if (p.file.endsWith('/index.html') && p.file.includes('/courses/') && !p.file.includes('/day-')) {
      // Landing day-points: every day summary carries K, A and U labels.
      assert.ok(h.includes('<span dir="ltr">K Knowledge</span>'), `${p.file}: landing carries K Knowledge`);
      assert.ok(h.includes('<span dir="ltr">A Attitude</span>'), `${p.file}: landing carries A Attitude`);
      assert.ok(h.includes('<span dir="ltr">U Upskill</span>'), `${p.file}: landing carries U Upskill`);
    }
  }
  assert.equal(dls, 65, '65 kasu blocks (55 Level 1 day pages + 10 First Customer day pages)');
});

test('KASU stays English on the live First Job day pages, First Customer landing and Contractors page (Dec 2026 follow-up to PR #104)', () => {
  // Same rule as the Phase 5 guard. These pages went live in
  // Phases 2-3 with Arabic-only KASU labels; fixed here after #104
  // merged. Days 4-5 of First Job use «هدف إضافي» (no ال) — kept
  // as-is, only the English letter+word was added.
  const bare = ['<dt>المعرفة</dt>', '<dt>الاتجاه</dt>', '<dt>المهارة</dt>', '<dt>الهدف الإضافي</dt>', '<dt>هدف إضافي</dt>',
    '<strong>هتتعلم إيه:</strong>', '<strong>هتفكر إزاي:</strong>', '<strong>الهدف الإضافي:</strong>'];
  const want = ['K Knowledge', 'A Attitude', 'S Skill', 'U Upskill'];
  const labels = ['المعرفة', 'الاتجاه', 'المهارة', 'الهدف الإضافي'];
  for (let d = 1; d <= 5; d++) {
    const f = `ar/job-seekers/first-job/day-${d}/index.html`;
    const h = read(f);
    for (const b of bare) assert.ok(!h.includes(b), `${f}: bare Arabic-only KASU label: ${b}`);
    assert.ok(h.includes('أهداف النهاردة (KASU)'), `${f}: objectives heading carries KASU`);
    const blocks = [...h.matchAll(/<dl class="kasu">([\s\S]*?)<\/dl>/g)];
    assert.equal(blocks.length, 1, `${f}: one kasu block`);
    const dts = [...blocks[0][1].matchAll(/<dt>([\s\S]*?)<\/dt>/g)].map((m) => m[1]);
    assert.equal(dts.length, 4, `${f}: kasu block has 4 rows`);
    dts.forEach((dt, i) => {
      assert.ok(dt.includes(`<span dir="ltr">${want[i]}</span>`), `${f}: row ${i + 1} carries ${want[i]}`);
      assert.ok(dt.includes(labels[i]) || (i === 3 && dt.includes('هدف إضافي')), `${f}: row ${i + 1} carries its Arabic label`);
    });
  }
  // First Customer landing: 10 day summaries, K/A/U each (no S on landings, same as Phase 5).
  const fc = read('ar/founders/first-customer/index.html');
  for (const b of bare) assert.ok(!fc.includes(b), `FC landing: bare Arabic-only KASU label: ${b}`);
  for (const w of ['K Knowledge', 'A Attitude', 'U Upskill']) {
    assert.equal((fc.match(new RegExp(`<span dir="ltr">${w}</span>`, 'g')) || []).length, 10, `FC landing: 10x ${w}`);
  }
  // Contractors: the one KASU sentence now carries all four letters.
  const ct = read('ar/programs/selling-to-contractors/index.html');
  for (const w of want) assert.ok(ct.includes(`<span dir="ltr">${w}</span>`), `Contractors: carries ${w}`);
});

test('First Customer day pages keep the English structure (Dec 2026 audit, fix/ar-fc-audit)', () => {
  // Translator E's build shifted every Arabic text one node late: h2s
  // held body paragraphs, asides held section/quiz text, the tail
  // repeated Upskill/Model Answers/answer key in English. Rebuilt from
  // the English skeleton, so the structure must match the English twin:
  // same h2 count, short headings, same aside count, no English aside.
  const latin = (t) => {
    const letters = [...t].filter((c) => /[A-Za-z]/.test(c)).length;
    const alpha = [...t].filter((c) => /[A-Za-z\u0600-\u06FF]/.test(c)).length;
    return alpha ? letters / alpha : 0;
  };
  for (let d = 1; d <= 10; d++) {
    const f = `ar/founders/first-customer/day-${d}/index.html`;
    const h = read(f);
    const en = read(`founders/first-customer/day-${d}/index.html`);
    const h2s = [...h.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    const enH2s = [...en.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    assert.equal(h2s.length, enH2s.length, `${f}: h2 count matches English twin`);
    for (const t of h2s) assert.ok(t.length <= 90, `${f}: heading is a title, not body text: ${t.slice(0, 60)}`);
    assert.ok(h.includes('إجابات نموذجية'), `${f}: Model Answers heading in Arabic`);
    assert.ok(h.includes('المراجع'), `${f}: References heading in Arabic`);
    assert.ok(!/<h2[^>]*>Model Answers<\/h2>/.test(h), `${f}: no English Model Answers h2`);
    assert.ok(!/<h2[^>]*>References<\/h2>/.test(h), `${f}: no English References h2`);
    const asides = [...h.matchAll(/<aside class="note">([\s\S]*?)<\/aside>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const enAsides = [...en.matchAll(/<aside class="note">([\s\S]*?)<\/aside>/g)];
    assert.equal(asides.length, enAsides.length, `${f}: aside count matches English twin`);
    for (const a of asides) assert.ok(latin(a) <= 0.5, `${f}: no English aside: ${a.slice(0, 60)}`);
    // The English tail duplicates are gone: the model-answers intro and
    // the final English notes must not appear anywhere in the file.
    assert.ok(!h.includes('These are examples, not scripts'), `${f}: no English model-answers intro`);
    assert.ok(!h.includes('Quiz answer key:'), `${f}: no English answer key`);
  }
});

test('Arabic font is self-hosted and the RTL sheet uses the shared identity roles', () => {
  // The 8 woff2 files cannot ride the push-files flow (UTF-8 text only),
  // so this commit carries the identical font bytes as data URIs in
  // arabic-fonts.css, loaded only by /ar/ pages. Follow-up: commit the
  // woff2 files under assets/fonts/ from a machine with git push access
  // and switch these faces back to url() references.
  const fonts = read('assets/arabic-fonts.css');
  const faces = [...fonts.matchAll(/@font-face \{[^}]*font-weight: (\d+);[^}]*src: url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g)];
  assert.equal(faces.length, 8, '8 data-URI faces (400/500/600/700 x arabic/latin)');
  for (const [, w, b64] of faces) {
    assert.ok(Buffer.from(b64, 'base64').subarray(0, 4).toString('latin1') === 'wOF2', `face ${w} decodes to wOF2`);
  }
  assert.ok(!existsSync(join(ROOT, 'assets/fonts/ibmplexsansarabic-400-arabic.woff2')), 'no binary woff2 in this commit (see note above)');
  const ar = read('assets/arabic.css');
  // Colours come only from tokens.css role variables: no literal colour,
  // no retired navy/gold variable, no palette definition of its own.
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(ar), 'no literal colours in arabic.css');
  assert.ok(!/var\(--(navy|white|gold|sand)\b/.test(ar), 'no retired navy/gold variables');
  assert.ok(!/--[a-z0-9-]+\s*:/.test(ar), 'arabic.css defines no custom properties');
  for (const role of ['var(--accent)', 'var(--ink)', 'var(--ink-dim)']) assert.ok(ar.includes(role), `uses ${role}`);
});

test('sitemap lists both Arabic pages with lastmod and hreflang alternates', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  for (const p of AR) {
    const block = xml.match(new RegExp(`<url>\\s*<loc>${p.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>[\\s\\S]*?</url>`));
    assert.ok(block, `sitemap lists ${p.url}`);
    assert.match(block[0], /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/, 'lastmod present');
    if (p.en) assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="en" href="${p.enUrl}" />`), 'hreflang en');
    if (p.en) assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="ar" href="${p.url}" />`), 'hreflang ar');
  }
  // The English twins carry the same alternates in their own entries.
  assert.ok(xml.includes('<xhtml:link rel="alternate" hreflang="ar" href="https://medjay.pro/ar/" />'));
  assert.ok(xml.includes('<xhtml:link rel="alternate" hreflang="ar" href="https://medjay.pro/ar/info/stevensaad/" />'));
});

test('Blank-screen fix (Dec 2026): hero visible on first paint, skip link cannot widen the page', () => {
  for (const p of AR) {
    const h = read(p.file);
    // Skip link: clip technique, never left:-9999px (in RTL that created
    // ~10,000px of horizontal overflow and loaded a blank navy screen).
    assert.ok(!/\.skip-link\{[^}]*left:-9999px/.test(h), `${p.file}: no left:-9999px skip link`);
    assert.ok(h.includes('clip-path:inset(50%)'), `${p.file}: skip link hidden with clip`);
    assert.ok(h.includes('.skip-link:focus'), `${p.file}: skip link shows on focus`);
    // Observer must fire early and must have a safety net: threshold 0,
    // 200px rootMargin, immediate in-view reveal, 1s fallback.
    assert.ok(h.includes('threshold:0'), `${p.file}: observer threshold 0`);
    assert.ok(h.includes("rootMargin:'0px 0px 200px 0px'"), `${p.file}: observer rootMargin 200px`);
    assert.ok(h.includes('revealInView()'), `${p.file}: in-view reveal on load`);
    assert.ok(h.includes('setTimeout(() => { if (revealedByObserver === 0)'), `${p.file}: 1s safety net`);
  }
  // Hero content carries no .reveal class: visible on first paint.
  const home = read('ar/index.html');
  for (const el of ['<p class="tagline-small">', '<span class="eyebrow">', '<h1 class="mj-foil-text">', '<p class="lede">', '<div class="trust-line">']) {
    assert.ok(home.includes(el), `hero element visible without reveal: ${el}`);
  }
  assert.ok(!home.includes('<p class="tagline-small reveal">'), 'hero tagline has no reveal class');
  assert.ok(!/<h1 class="[^"]*\breveal\b/.test(home), 'hero h1 has no reveal class');
  // Info page: its only content blocks carry no .reveal class.
  const info = read('ar/info/stevensaad/index.html');
  assert.ok(info.includes('<div class="founder-copy">'), 'founder copy visible without reveal');
  assert.ok(info.includes('<div class="credentials">'), 'credentials visible without reveal');
  // RTL safety net: no horizontal overflow can widen the page again.
  const ar = read('assets/arabic.css');
  assert.ok(ar.includes('overflow-x: clip'), 'arabic.css clips horizontal overflow');
});

test('Launch: every English twin shows an العربية toggle to its Arabic twin', () => {
  // Steven, 9 Dec 2026 (launch): the العربية button is live on all 99
  // English twins, linking to the Arabic twin. Restore was by re-adding
  // the anchor after the nav-cta line, plus the arabic.css link for the
  // .lang-toggle rule.
  for (const p of AR.filter((x) => x.en)) {
    const en = read(p.en);
    assert.ok(en.includes(`<a class="lang-toggle" href="${p.url.replace('https://medjay.pro', '')}" lang="ar" hreflang="ar">العربية</a>`), `${p.en}: العربية toggle with correct href`);
    assert.ok(en.includes('<link rel="stylesheet" href="/assets/arabic.css">'), `${p.en}: arabic.css linked for .lang-toggle`);
    // The Arabic page keeps its English toggle back.
    const ar = read(p.file);
    assert.ok(ar.includes(`<a class="lang-toggle" href="${p.enUrl.replace('https://medjay.pro', '')}" lang="en" hreflang="en">English</a>`), `${p.file}: English toggle kept`);
  }
});

test('Launch: English pages with no Arabic twin carry no toggle', () => {
  // /courses/ hub, the English-only CV rater, /privacy/
  // and the closed launch page have no Arabic twin, so no toggle.
  for (const f of ['courses/index.html', 'job-seekers/rate-your-cv/index.html', 'privacy/index.html', 'programs/uae-launch/index.html', 'programs/usa-real-estate/index.html', 'programs/usa-real-estate-video/index.html', 'programs/usa-real-estate-enterprise/index.html', 'hospitality-courses/index.html']) {
    const html = read(f);
    assert.ok(!/<a class="lang-toggle"/.test(html), `${f}: no toggle`);
    assert.ok(!html.includes('>العربية</a>'), `${f}: no العربية button`);
  }
});

// ---- Phase 2 articles: static Arabic twins of the DB-rendered articles ----

for (const p of AR_ARTICLES) {
  test(`arabic article exists with rtl head: ${p.file}`, () => {
    assert.ok(existsSync(join(ROOT, p.file)), `${p.file} exists`);
    const h = read(p.file);
    assert.match(h, /<html lang="ar" dir="rtl"( data-theme="light")?>/, 'lang="ar" dir="rtl"');
    assert.ok(h.includes(`<link rel="canonical" href="${p.url}">`), 'canonical is the Arabic URL');
    assert.ok(h.includes(`<meta property="og:url" content="${p.url}">`), 'og:url is the Arabic URL');
    assert.ok(h.includes('<meta property="og:locale" content="ar_EG">'), 'og:locale ar_EG');
    assert.ok(h.includes('"inLanguage": "ar"'), 'JSON-LD inLanguage ar');
    assert.ok(h.includes('<link rel="stylesheet" href="/assets/arabic.css">'), 'arabic.css linked');
    assert.ok(h.includes('<link rel="preload" as="style" href="/assets/arabic-fonts.css"'), 'arabic-fonts.css preloaded (non-blocking)');
    assert.ok(h.includes('<noscript><link rel="stylesheet" href="/assets/arabic-fonts.css"></noscript>'), 'fonts fallback without JS');
    const noNoscript = h.replace(/<noscript>[\s\S]*?<\/noscript>/g, '');
    assert.ok(!noNoscript.includes('<link rel="stylesheet" href="/assets/arabic-fonts.css">'), 'fonts CSS is not render-blocking');
    // hreflang: both the English article canonical
    // (functions/articles/[slug].js) and the Arabic URL end in a slash.
    assert.ok(h.includes(`<link rel="alternate" hreflang="en" href="${p.enUrl}">`), 'hreflang en');
    assert.ok(h.includes(`<link rel="alternate" hreflang="ar" href="${p.url}">`), 'hreflang ar');
    assert.ok(h.includes(`<link rel="alternate" hreflang="x-default" href="${p.enUrl}">`), 'hreflang x-default');
    // English toggle back to the English article; no العربية toggle.
    const slug = p.file.split('/')[2];
    assert.ok(h.includes(`<a class="lang-toggle" href="/articles/${slug}/" lang="en" hreflang="en">English</a>`), 'toggle to English twin');
    assert.ok(!h.includes('>العربية</a>'), 'no العربية button');
    // Same comment thread as the English article (the API is keyed by
    // article id, so the Arabic page loads and posts to the same thread).
    const id = p.id ?? 'articleId';
    assert.ok(h.includes(`encodeURIComponent(${id})`), 'comments load from the shared thread');
    assert.ok(h.includes(`article_id: ${id},`), 'comment submit carries the English article_id');
    if (!p.id) {
      assert.ok(h.includes('<section id="comments" hidden>'), 'comments hidden until the English twin is live');
      assert.ok(h.includes(`a.slug === '${slug}'`), 'thread id looked up by slug');
    }
    assert.ok(h.includes('0x4AAAAAAEdGei9y6nHiNLdP'), 'Turnstile site key kept');
    // Arabic nav points at the Arabic hub.
    assert.ok(h.includes('<li><a href="/ar/job-seekers/">الباحثين عن شغل</a></li>'), 'nav job-seekers link is the Arabic hub');
    // Blank-screen guards, same as the static pages.
    assert.ok(!/\.skip-link\{[^}]*left:-9999px/.test(h), 'no left:-9999px skip link');
    assert.ok(h.includes('clip-path:inset(50%)'), 'skip link hidden with clip');
    assert.ok(h.includes('threshold:0'), 'observer threshold 0');
    assert.ok(h.includes("rootMargin:'0px 0px 200px 0px'"), 'observer rootMargin 200px');
    assert.ok(h.includes('revealInView()'), 'in-view reveal on load');
    assert.ok(h.includes('setTimeout(() => { if (revealedByObserver === 0)'), '1s safety net');
  });

  test(`arabic article has no forbidden rendering: ${p.file}`, () => {
    // "دورة البيع" is the sales cycle, not a course.
    let text = withoutApprovedTitles(visible(read(p.file))).replaceAll('دورة البيع', ' ');
    // Steven's text for this article (27 Dec 2026, wording unchanged) says
    // "إطار MEDJAY" once. Only that exact phrase on that page is exempt.
    if (p.file.includes('/real-estate-objection-handling/')) text = text.replace('نظام A.R.T. هو إطار MEDJAY للتعامل مع الاعتراضات', ' ');
    for (const bad of ['إطار', 'نجمة', 'إطار الفن', 'سمسار', 'سماسرة', 'سمسرة', 'دورة', 'زبون', 'إغلاق الصفقة']) {
      assert.ok(!text.includes(bad), `forbidden rendering present: ${bad}`);
    }
  });

  test(`arabic article has no buy button: ${p.file}`, () => {
    const h = read(p.file);
    assert.ok(!/gumroad\.com|payhip\.com/i.test(h), 'no checkout links');
    assert.ok(!/اشترِ الآن|Buy Now/i.test(visible(h)), 'no buy button');
  });
}

test('sitemap lists the 3 Arabic article twins with hreflang alternates', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  // Phase 2 twins only (ids 11-13); the Phase 4 twins (ids 1-10) have
  // their own test below with their own lastmod dates.
  for (const p of AR_ARTICLES.filter((a) => a.id >= 11)) {
    const block = xml.match(new RegExp(`<url>\\s*<loc>${p.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>[\\s\\S]*?</url>`));
    assert.ok(block, `sitemap lists ${p.url}`);
    assert.match(block[0], /<lastmod>2026-12-03<\/lastmod>/, 'lastmod is the article date');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="en" href="${p.enUrl}" />`), 'hreflang en');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="ar" href="${p.url}" />`), 'hreflang ar');
  }
});

test('Phase 2 Rule 1: STAR stays English on day 4 with each letter explained in Egyptian', () => {
  const h = visible(read('ar/job-seekers/first-job/day-4/index.html'));
  assert.ok(h.includes('STAR'), 'STAR stays English');
  assert.ok(!h.includes('نجمة'), 'never نجمة');
  for (const w of ['Situation', 'Task', 'Action', 'Result']) {
    assert.ok(h.includes(w), `${w} explained`);
  }
  assert.ok(/framework developed by Steven Saad/.test(h), 'framework stays English in the credit line');
  assert.ok(h.includes('A.R.T. (Acknowledge, Reframe, Transition) is a MEDJAY framework developed by Steven Saad.'), 'credit line verbatim in English');
  assert.ok(!h.includes('إطار'), 'no إطار anywhere on day 4');
});

test('Phase 2: CV rater is English-only, said plainly before its link', () => {
  const h = read('ar/job-seekers/index.html');
  const note = 'مقيّم السيرة الذاتية بالإنجليزي بس.';
  assert.ok(h.includes(note), 'English-only note present');
  const linkAt = h.indexOf('href="/job-seekers/rate-your-cv/"');
  assert.ok(linkAt > 0, 'rater link present');
  assert.ok(h.indexOf(note) < linkAt, 'note precedes the rater link');
});

test('Phase 2: English article renderer carries the hreflang pair for the 3 twins', () => {
  const fn = read('functions/articles/[slug].js');
  assert.ok(fn.includes('ARABIC_ARTICLE_SLUGS'), 'twin slug set exists');
  for (const slug of ['how-to-write-a-cv-that-gets-interviews-uae', 'job-application-emails-that-get-replies', 'fix-your-linkedin-profile-before-you-apply']) {
    assert.ok(fn.includes(`'${slug}'`), `twin listed: ${slug}`);
  }
  assert.ok(fn.includes('hreflangAr'), 'hreflangAr plumbed into pageShell');
  assert.ok(fn.includes('hreflang="ar"'), 'alternate ar emitted');
  // Launch (Steven, 9 Dec 2026): the renderer emits the العربية toggle only
  // when the article has an Arabic twin (hreflangAr set); otherwise none.
  assert.ok(fn.includes('hreflangAr ? `<a class="lang-toggle"'), 'conditional العربية toggle in the renderer');
  assert.ok(fn.includes("hreflangAr.replace('https://medjay.pro', '')"), 'toggle href is the Arabic twin path');
  assert.ok(fn.includes('.lang-toggle{'), 'toggle styled inline in the renderer');
});

test('Interest form on the Arabic pages that carry one (Contractors + Egypt x2)', () => {
  const forms = [
    ['ar/programs/egypt-real-estate/index.html', 'egypt-real-estate', 'اطلب الشراء'],
    ['ar/programs/egypt-real-estate-enterprise/index.html', 'egypt-real-estate-enterprise', 'اطلب عرض سعر'],
    ['ar/programs/selling-to-contractors/index.html', 'selling-to-contractors', 'اطلب عرض سعر'],
  ];
  for (const [file, program, submit] of forms) {
    const h = read(file);
    assert.ok(h.includes('<form id="interest-form"'), `${file}: form present`);
    assert.ok(h.includes(`<input type="hidden" name="program" value="${program}">`), `${file}: program value`);
    assert.ok(h.includes('https://challenges.cloudflare.com/turnstile/v0/api.js'), `${file}: Turnstile script`);
    assert.ok(h.includes('0x4AAAAAAEdGei9y6nHiNLdP'), `${file}: Turnstile site key`);
    assert.ok(h.includes("fetch('/api/program-interest'"), `${file}: submits to the program-interest API`);
    assert.ok(h.includes(`<button type="submit" class="btn-primary">${submit}</button>`), `${file}: submit label`);
    // The honeypot hides with clip, never left:-9999px (PR #97 bug).
    // (The skip-link CSS comment mentions left:-9999px by name, so
    // match the actual .hp-field rule, not the bare string.)
    assert.ok(!/\.hp-field\{[^}]*left:-9999px/.test(h), `${file}: no left:-9999px honeypot`);
    // Proposal buttons go to the form, not to /ar/#contact.
    assert.ok(h.includes('href="#request"'), `${file}: proposal button points at the form`);
  }
});

test('sitemap lists the 10 Phase 4 Arabic article twins with hreflang alternates', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  const LASTMOD = {
    'batman-or-superman': '2026-08-27',
    'the-most-dangerous-words-in-sales': '2026-09-04',
    'how-to-become-a-real-estate-agent-in-dubai': '2026-11-13',
    'what-happens-after-you-get-your-real-estate-license': '2026-11-13',
    'first-day-at-work-what-to-do': '2026-11-22',
    'first-week-at-work-how-to-settle-in': '2026-11-22',
    'first-month-at-work-how-to-prove-yourself': '2026-11-22',
    'real-estate-sales-training-dubai-after-rera': '2026-12-01',
    'sales-training-real-estate-brokers-uae-buyers-guide': '2026-12-01',
    'real-estate-sales-training-usa-after-license': '2026-12-01',
  };
  for (const p of AR_ARTICLES.filter((a) => a.id <= 10)) {
    const slug = p.file.split('/')[2];
    const block = xml.match(new RegExp(`<url>\\s*<loc>${p.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>[\\s\\S]*?</url>`));
    assert.ok(block, `sitemap lists ${p.url}`);
    assert.match(block[0], new RegExp(`<lastmod>${LASTMOD[slug]}</lastmod>`), 'lastmod is the article date');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="en" href="${p.enUrl}" />`), 'hreflang en');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="ar" href="${p.url}" />`), 'hreflang ar');
  }
});

test('Phase 4: English article renderer carries the hreflang pair for the 10 new twins', () => {
  const fn = read('functions/articles/[slug].js');
  for (const slug of ['batman-or-superman', 'the-most-dangerous-words-in-sales', 'how-to-become-a-real-estate-agent-in-dubai', 'what-happens-after-you-get-your-real-estate-license', 'first-day-at-work-what-to-do', 'first-week-at-work-how-to-settle-in', 'first-month-at-work-how-to-prove-yourself', 'real-estate-sales-training-dubai-after-rera', 'sales-training-real-estate-brokers-uae-buyers-guide', 'real-estate-sales-training-usa-after-license']) {
    assert.ok(fn.includes(`'${slug}'`), `twin listed: ${slug}`);
  }
});

test('sitemap lists the 76 Phase 5 Arabic course pages with hreflang alternates', async () => {
  const xml = await (await sitemap({ env: {} })).text();
  for (const p of AR.filter((a) => (a.file.startsWith('ar/courses/') && !a.file.startsWith('ar/courses/advanced/')) || a.file.startsWith('ar/founders/first-customer/day-'))) {
    const block = xml.match(new RegExp(`<url>\\s*<loc>${p.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>[\\s\\S]*?</url>`));
    assert.ok(block, `sitemap lists ${p.url}`);
    assert.match(block[0], /<lastmod>2026-12-08<\/lastmod>/, 'lastmod is the creation date');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="en" href="${p.enUrl}" />`), 'hreflang en');
    assert.ok(block[0].includes(`<xhtml:link rel="alternate" hreflang="ar" href="${p.url}" />`), 'hreflang ar');
  }
});

// ---- Identity (Steven, 16 Dec 2026): oxblood / ivory / deep antique gold ----
// Same strength as tests/identity-tokens.test.js, for the Arabic scope:
// every Arabic page links the shared tokens.css before its own <style>,
// defines no palette, keeps no retired navy/gold colour, uses the new
// mark and theme-color, and mirrors its English twin's layout split.

const ID_TOKENS_LINK = '<link rel="stylesheet" href="/assets/tokens.css">';
const ID_OLD = /#(0a1428|101d34|16233d|c9a24b|e8c572|f7f4ec|b7bccb|d2aa5c|e3c478|14100a|16264a)\b|rgba\(\s*(10\s*,\s*20\s*,\s*40|201\s*,\s*162\s*,\s*75|232\s*,\s*197\s*,\s*114|247\s*,\s*244\s*,\s*236|210\s*,\s*170\s*,\s*92|5\s*,\s*10\s*,\s*24)\s*,/i;
const ID_OLD_VAR = /var\(--(navy(-2|-3)?|white(-dim)?|gold(-bright)?|sand)\s*[,)]/;
const ID_PALETTE_DEF = /--(navy(-2|-3)?|white(-dim)?|gold(-bright)?|sand|line|bg(-2|-3|-rgb)?|ink(-dim|-soft|-rgb)?|accent(-bright|-fill|-fill-hover|-rgb|-bright-rgb)?|on-fill|sand-fill|focus-ring|mj-[a-z0-9-]+)\s*:/;
const ALL_AR = [...AR, ...AR_ARTICLES];
const isIvoryFirst = (f) => /^ar\/courses\/[a-z0-9-]+-essentials\//.test(f) || /^ar\/(job-seekers|articles|founders)\//.test(f);

test('Identity: every Arabic page links tokens.css first, defines no palette and keeps no navy/gold', () => {
  for (const p of ALL_AR) {
    const h = read(p.file);
    const link = h.indexOf(ID_TOKENS_LINK);
    assert.ok(link > -1, `${p.file}: links tokens.css`);
    const style = h.indexOf('<style');
    if (style > -1) assert.ok(link < style, `${p.file}: tokens.css comes before the inline <style>`);
    const def = h.match(ID_PALETTE_DEF);
    assert.ok(!def, `${p.file}: defines ${def && def[0]} (palette lives in assets/tokens.css only)`);
    const old = h.match(ID_OLD);
    assert.ok(!old, `${p.file}: retired colour ${old && old[0]}`);
    const oldVar = h.match(ID_OLD_VAR);
    assert.ok(!oldVar, `${p.file}: retired variable ${oldVar && oldVar[0]}`);
  }
});

test('Identity: Arabic theme-color is oxblood and the header uses the new mark', () => {
  for (const p of ALL_AR) {
    const h = read(p.file);
    assert.ok(h.includes('<meta name="theme-color" content="#4A1218">'), `${p.file}: theme-color #4A1218`);
    assert.ok(h.includes('<img src="/assets/medjay-mark.png" alt="" width="45" height="36" fetchpriority="high">'), `${p.file}: new mark`);
    assert.ok(!h.includes('medjay-mark-nav.png'), `${p.file}: old navy-era mark gone`);
  }
});

test('Identity: Arabic reading pages are ivory-first, selling pages dark-first, same as the English twin', () => {
  for (const p of ALL_AR) {
    const h = read(p.file);
    const light = /<html lang="ar" dir="rtl" data-theme="light">/.test(h);
    assert.equal(light, isIvoryFirst(p.file), `${p.file}: ${isIvoryFirst(p.file) ? 'ivory-first' : 'dark-first'}`);
    if (p.en) {
      const enLight = /<html lang="en" data-theme="light">/.test(read(p.en));
      assert.equal(light, enLight, `${p.file}: same layout split as ${p.en}`);
    }
  }
  // Articles mirror the English article renderer (ivory-first).
  assert.ok(read('functions/articles/[slug].js').includes('<html lang="en" data-theme="light">'));
});

test('Identity: gold-gradient headline only where the English twin has one, and only on dark-first pages', () => {
  for (const p of ALL_AR) {
    const h = read(p.file);
    const foil = h.includes('mj-foil-text');
    if (foil) assert.ok(!isIvoryFirst(p.file), `${p.file}: no gradient text on an ivory-first page`);
    if (p.en) assert.equal(foil, read(p.en).includes('mj-foil-text'), `${p.file}: foil headline matches ${p.en}`);
  }
});

test('Identity: the 7 Arabic OG images exist at their unchanged URLs', () => {
  for (const key of ['advanced', 'courses', 'programs', 'articles', 'founders', 'job-seekers', 'home']) {
    const f = `assets/og/${key}-ar.jpg`;
    assert.ok(existsSync(join(ROOT, f)), `${f} exists`);
    const b = readFileSync(join(ROOT, f));
    assert.ok(b[0] === 0xff && b[1] === 0xd8, `${f} is a JPEG`);
  }
  const og = read('tools/og-images.mjs');
  assert.ok(/LANGS = LANG_ARG \? \[LANG_ARG\.slice\(7\)\] : \['en', 'ar'\]/.test(og), 'generator writes both languages by default');
});
