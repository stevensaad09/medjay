// Renders the 1200x630 oxblood/deep-antique-gold social (Open Graph)
// images into assets/og/, one per site section. Colours come from
// assets/tokens.css. Writes the English image and its Arabic -ar.jpg
// twin (Arabic text from OG_SECTIONS, RTL layout) for every section.
// Uses the site's own self-hosted fonts through a throwaway local
// static server and the pre-installed Chromium (Playwright).
//
// Run from the repo root:  node tools/og-images.mjs [--lang=en|ar] [--only=key,key]
// (no flag = both languages and every section; --only limits the run to
// the named section keys). Sections with no `ar` entry are English only.
// Re-run only when a section's wording or the design changes; the PNGs
// are committed, the site itself has no build step.

import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { OG_SECTIONS } from '../functions/_lib/og.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = process.cwd();
const LANG_ARG = process.argv.find((a) => a.startsWith('--lang='));
const LANGS = LANG_ARG ? [LANG_ARG.slice(7)] : ['en', 'ar'];
const ONLY_ARG = process.argv.find((a) => a.startsWith('--only='));
const ONLY = ONLY_ARG ? ONLY_ARG.slice(7).split(',') : null;
const TYPES = { '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.html': 'text/html' };

function page(s, lang) {
  const ar = lang === 'ar';
  const t = ar ? s.ar : s.en;
  return `<!DOCTYPE html><html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/tokens.css"><link rel="stylesheet" href="/assets/fonts.css">${ar ? '<link rel="stylesheet" href="/assets/arabic-fonts.css">' : ''}
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{background:var(--bg);color:var(--ink);font-family:${ar ? "'IBM Plex Sans Arabic'," : ''}'Inter',sans-serif;position:relative}
.glow{position:absolute;${ar ? 'left' : 'right'}:-160px;top:-220px;width:760px;height:760px;border-radius:50%;background:radial-gradient(circle,rgba(var(--accent-rgb),.20),transparent 66%)}
.frame{position:absolute;inset:28px;border:1px solid rgba(var(--ink-rgb),.13)}
.rule{position:absolute;left:72px;right:72px;top:118px;height:1px;background:rgba(var(--ink-rgb),.18)}
.rule:before{content:"";position:absolute;top:-4px;${ar ? 'right' : 'left'}:38%;width:9px;height:9px;border-radius:50%;background:var(--accent-bright);box-shadow:0 0 12px rgba(var(--accent-bright-rgb),.7)}
.brand{position:absolute;top:56px;${ar ? 'right' : 'left'}:72px;display:flex;align-items:center;gap:14px;direction:ltr}
.brand img{height:44px;width:auto}
.brand span{font-family:'Fraunces',serif;font-weight:700;font-size:26px;letter-spacing:.12em}
.domain{position:absolute;top:66px;${ar ? 'left' : 'right'}:72px;font-family:'IBM Plex Mono',monospace;font-size:18px;color:var(--ink-dim);letter-spacing:.08em;direction:ltr}
.body{position:absolute;left:72px;right:72px;top:168px}
.eyebrow{font-family:${ar ? "'IBM Plex Sans Arabic'" : "'IBM Plex Mono',monospace"};font-size:${ar ? 26 : 20}px;letter-spacing:${ar ? '0' : '.2em'};text-transform:uppercase;color:var(--accent);font-weight:${ar ? 600 : 500}}
h1{font-family:${ar ? "'IBM Plex Sans Arabic'" : "'Fraunces',serif"};font-weight:${ar ? 700 : 600};font-size:${ar ? 64 : 68}px;line-height:${ar ? 1.3 : 1.08};letter-spacing:${ar ? '0' : '-.01em'};margin-top:22px;padding-bottom:.14em;max-width:1000px}
p{font-size:${ar ? 28 : 26}px;line-height:1.45;color:var(--ink-dim);margin-top:16px;max-width:900px}
.bar{position:absolute;bottom:28px;left:28px;right:28px;height:8px;background:var(--mj-foil)}
</style></head><body>
<div class="glow"></div><div class="frame"></div>
<div class="brand"><img src="/assets/medjay-mark.png" alt=""><span class="mj-foil-text">MEDJAY</span></div>
<div class="domain">medjay.pro</div>
<div class="rule"></div>
<div class="body"><div class="eyebrow">${t.eyebrow}</div><h1 class="mj-foil-text">${t.title}</h1><p>${t.sub}</p></div>
<div class="bar"></div>
</body></html>`;
}

const pages = new Map();
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pages.has(path)) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(pages.get(path)); }
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    const buf = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(buf);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

await mkdir(join(ROOT, 'assets/og'), { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const tab = await ctx.newPage();
for (const s of OG_SECTIONS) {
  if (ONLY && !ONLY.includes(s.key)) continue;
  for (const lang of LANGS) {
    if (!s[lang]) continue;
    const key = `/__og/${s.key}-${lang}.html`;
    pages.set(key, page(s, lang));
    await tab.goto(base + key, { waitUntil: 'networkidle' });
    await tab.evaluate(() => document.fonts.ready);
    const out = `assets/og/${s.key}${lang === 'ar' ? '-ar' : ''}.jpg`;
    await tab.screenshot({ path: join(ROOT, out), type: 'jpeg', quality: 86 });
    console.log('wrote', out);
  }
}
await browser.close();
server.close();
