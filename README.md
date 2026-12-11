# MEDJAY

## SEO build (no site build step)

Cloudflare Pages serves this repo as is. Two scripts keep the static
pages' SEO data in sync; run them from the repo root and commit the result:

- `node tools/seo-build.mjs`: regenerates JSON-LD (Organization, Person,
  BreadcrumbList, Course, Article), og/twitter image tags and
  `functions/_data/site-seo.json` from the pages' own data. Run it after
  editing a page; `--check` fails if a page is out of date (also a test).
- `node tools/og-images.mjs`: re-renders the 1200x630 social images in
  `assets/og/` (wording in `functions/_lib/og.js`).
