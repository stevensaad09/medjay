# MEDJAY

## Colours (one file)

All English-site colours live in `assets/tokens.css` (oxblood / ivory /
deep antique gold foil, plus the light/dark theme scopes and the shared
foil button and heading utilities). Pages and Function templates link it
and define no palette variables of their own; a colour change means
editing that file only (`tests/identity-tokens.test.js` guards this).
Reading pages are ivory-first via `<html lang="en" data-theme="light">`.
The Arabic site (`ar/`, `functions/ar/`) is frozen on its own palette and
does not use `tokens.css`.

## SEO build (no site build step)

Cloudflare Pages serves this repo as is. Two scripts keep the static
pages' SEO data in sync; run them from the repo root and commit the result:

- `node tools/seo-build.mjs`: regenerates JSON-LD (Organization, Person,
  BreadcrumbList, Course, Article), og/twitter image tags and
  `functions/_data/site-seo.json` from the pages' own data. Run it after
  editing a page; `--check` fails if a page is out of date (also a test).
  `--check` also fails when an indexable page has no JSON-LD or uses the
  home social image outside `/` and `/ar/`. A new section therefore needs
  an entry in `functions/_lib/og.js` and an image. hreflang links are
  added wherever a page has a static English/Arabic twin.
- `node tools/og-images.mjs`: re-renders the 1200x630 social images in
  `assets/og/` (wording in `functions/_lib/og.js`). `--only=books,books-ar`
  renders just those images.
