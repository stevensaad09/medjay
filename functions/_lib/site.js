// Shared page shell for server-rendered exam, certificate and verify
// pages: same navy/gold design, fonts, header and footer as the static
// site. Not a route: exports no onRequest handlers.

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// noindex sends "noindex, nofollow". `robots` overrides it with an exact
// X-Robots-Tag value (for example "noindex, follow" on exam pages).
export function htmlResponse(html, status = 200, { noindex = false, robots = '', cache = 'no-store' } = {}) {
  const headers = { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': cache };
  if (robots) headers['X-Robots-Tag'] = robots;
  else if (noindex) headers['X-Robots-Tag'] = 'noindex, nofollow';
  return new Response(html, { status, headers });
}

const BASE_CSS = `
  :root{ --maxw:1120px;
    --ok:#7fc79a; --bad:#e58b7b;
  }
  *{box-sizing:border-box;}
  body{margin:0; background:var(--bg); color:var(--ink); font-family:'Inter', sans-serif; font-size:16px; line-height:1.6; -webkit-font-smoothing:antialiased;}
  h1,h2,h3{font-family:'Fraunces', serif; font-weight:600; margin:0; color:var(--ink); letter-spacing:-0.01em;}
  a{color:inherit;}
  a:focus-visible, button:focus-visible, input:focus-visible{outline:2px solid var(--accent-bright); outline-offset:3px;}
  .wrap{max-width:var(--maxw); margin:0 auto; padding:0 28px;}
  @media (max-width:499px){ .wrap{padding:0 16px;} }
  .eyebrow{font-family:'IBM Plex Mono', monospace; font-size:12px; letter-spacing:0.18em; text-transform:uppercase; color:var(--accent);}
  .watchline{height:1px; background:var(--line); width:100%;}
  .skip-link{position:absolute; left:-9999px; top:0; background:var(--accent-fill); color:var(--on-fill); padding:10px 14px; z-index:100;}
  .skip-link:focus{left:12px; top:12px;}
  header{position:sticky; top:0; z-index:40; background:rgba(var(--bg-rgb),0.92); backdrop-filter:blur(8px); border-bottom:1px solid var(--line);}
  nav.wrap{display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; min-height:76px; row-gap:10px; padding-top:14px; padding-bottom:14px;}
  .brandmark{display:flex; align-items:center; gap:10px; text-decoration:none;}
  .brandmark img{height:34px; width:auto; display:block;}
  .brandmark span{font-family:'Fraunces', serif; font-weight:700; font-size:19px; letter-spacing:0.08em;}
  .navlinks{display:flex; flex-wrap:wrap; gap:10px 24px; list-style:none; margin:0; padding:0; order:3; flex-basis:100%; justify-content:center;}
  @media (min-width:780px){ .navlinks{flex-basis:auto; order:0; justify-content:flex-start; gap:32px;} }
  @media (max-width:499px){ .navlinks{gap:8px 16px;} .navlinks a{font-size:13px;} }
  .navlinks a{text-decoration:none; font-size:14px; color:var(--ink-dim);}
  .navlinks a:hover{color:var(--ink);}
  .nav-cta{font-size:14px; text-decoration:none; background:var(--accent-fill); color:var(--on-fill); font-weight:600; padding:10px 18px; border-radius:2px; white-space:nowrap;}
  .nav-cta:hover{background:var(--accent-fill-hover);}
  section{padding:64px 0;}
  .hero{padding:72px 0 56px;}
  .hero .eyebrow{margin-bottom:18px; display:block;}
  .hero h1{font-size:clamp(30px, 5vw, 50px); line-height:1.12; max-width:820px;}
  .lede{max-width:640px; font-size:18px; color:var(--ink-dim); margin:22px 0 0;}
  .btn-primary, .btn-ghost{font-family:'Inter', sans-serif; text-decoration:none; padding:14px 26px; border-radius:2px; display:inline-block; cursor:pointer; line-height:1.2;}
  .btn-primary[disabled]{opacity:.6; cursor:wait;}
  .btn-ghost{font-weight:600; font-size:15px; background:transparent; color:var(--ink); border:1px solid var(--line);}
  .btn-ghost:hover{border-color:var(--accent);}
  footer{border-top:1px solid var(--line); padding:40px 0 32px;}
  .footer-bottom{font-size:12.5px; color:var(--ink-dim); display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;}
  .footer-bottom a{color:inherit;}
`;

export function pageShell({ title, description = '', bodyContent, extraCss = '', extraHead = '', extraScript = '', noindex = false, robots = '', canonical = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeHtml(description)}">` : ''}
${canonical ? `<link rel="canonical" href="${escapeHtml(canonical)}">` : ''}
<meta name="theme-color" content="#4A1218">
<meta name="robots" content="${robots || (noindex ? 'noindex, nofollow' : 'index, follow')}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="/assets/favicon-32x32.png">
<link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png">
<link rel="stylesheet" href="/assets/tokens.css">
<link rel="stylesheet" href="/assets/nav.css">
<noscript><style>.nav-dropdown{position:static;opacity:1;visibility:visible;transform:none;box-shadow:none;border:0;min-width:0}</style></noscript>
<link rel="stylesheet" href="/assets/fonts.css">
${extraHead}
<style>${BASE_CSS}${extraCss}</style>
</head>
<body>
<a href="#main" class="skip-link">Skip to main content</a>
<header class="site-header">
<nav class="wrap" aria-label="Primary">
<a href="/" class="brandmark" aria-label="MEDJAY home">
<img src="/assets/medjay-mark.png" alt="" width="45" height="36">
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
</nav>
</header>
<div class="watchline site-line" role="presentation"></div>
${bodyContent}
<footer class="site-footer">
<div class="wrap">
<div class="footer-bottom">
<span>© ${new Date().getUTCFullYear()} MEDJAY. All rights reserved.</span>
<a href="/founders/">Founders</a>
<a href="/job-seekers/">Job Seekers</a>
<a href="/privacy/">Privacy Policy</a>
</div>
</div>
</footer>
${extraScript}
<script src="/assets/nav.js" defer></script>
</body>
</html>`;
}

// Shared "not found" page for /certificate/* and /verify/* (noindex).
export function certNotFoundPage() {
  return pageShell({
    title: 'Certificate Not Found | MEDJAY',
    noindex: true,
    bodyContent: `
<main id="main">
<section class="hero">
  <div class="wrap">
    <span class="eyebrow">Certificate verification</span>
    <h1>Certificate not found</h1>
    <p class="lede">We could not find a MEDJAY certificate with this number. Check that it was typed exactly as printed, for example MJ-RSE-2026-7K4Q9X.</p>
    <p style="margin-top:28px;"><a href="/courses/" class="btn-primary">Browse free courses</a></p>
  </div>
</section>
</main>`,
  });
}
