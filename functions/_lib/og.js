// Social (Open Graph) image sections. Not a route: exports no onRequest
// handlers. Single source for the image wording (tools/og-images.mjs),
// for which image each static page gets (tools/seo-build.mjs) and for
// the article Function. Order matters: the first prefix match wins.
// A section with no Arabic pages has no `ar` entry (no -ar.jpg is made).
// Every indexable page outside / and /ar/ needs a section of its own:
// `node tools/seo-build.mjs --check` fails on pages that fall back to home.

export const OG_SECTIONS = [
  {
    key: 'advanced', prefixes: ['/courses/advanced/'],
    en: { eyebrow: 'Advanced Courses', title: 'Level 2 courses for people who lead sales', sub: 'Advanced sales and leadership courses with a final exam and a verifiable certificate.', alt: 'MEDJAY Advanced Courses: Level 2 sales and leadership courses' },
    ar: { eyebrow: 'كورسات متقدمة', title: 'كورسات المستوى التاني للي بيقودوا البيع', sub: 'كورسات بيع وقيادة متقدمة، بامتحان نهائي وشهادة تقدر تتأكد منها.', alt: 'كورسات MEDJAY المتقدمة: كورسات المستوى التاني في البيع والقيادة' },
  },
  {
    key: 'courses', prefixes: ['/courses/'],
    en: { eyebrow: 'Free Courses', title: 'Free 5-day sales courses', sub: 'Self-study courses for retail, call center, B2B and team leaders. No sign-up wall.', alt: 'MEDJAY Free Courses: free 5-day sales courses' },
    ar: { eyebrow: 'كورسات مجانية', title: 'كورسات بيع مجانية في 5 أيام', sub: 'كورسات تذاكرها لوحدك: بيع التجزئة، الكول سنتر، B2B وقادة الفرق.', alt: 'كورسات MEDJAY المجانية: كورسات بيع مجانية في 5 أيام' },
  },
  {
    key: 'programs', prefixes: ['/programs/'],
    en: { eyebrow: 'Programs', title: 'Sales psychology training for real estate teams', sub: 'Self-study, video and enterprise programs for USA and UAE brokers, and for teams selling to contractors.', alt: 'MEDJAY Programs: sales psychology training for real estate teams' },
    ar: { eyebrow: 'البرامج', title: 'تدريب سيكولوجية البيع لفرق العقارات', sub: 'برامج ذاتية وفيديو وللشركات، للوسطاء في أمريكا والإمارات، وللفرق اللي بتبيع للمقاولين.', alt: 'برامج MEDJAY: تدريب سيكولوجية البيع لفرق العقارات' },
  },
  {
    key: 'articles', prefixes: ['/articles/'],
    en: { eyebrow: 'Articles', title: 'Field notes on sales psychology', sub: 'Longer reads on buyer behavior, careers and the method behind MEDJAY training.', alt: 'MEDJAY Articles: field notes on sales psychology' },
    ar: { eyebrow: 'مقالات', title: 'ملاحظات من الميدان عن سيكولوجية البيع', sub: 'قراءات أطول عن سلوك المشتري، والشغل، والطريقة اللي ورا تدريب MEDJAY.', alt: 'مقالات MEDJAY: ملاحظات من الميدان عن سيكولوجية البيع' },
  },
  {
    key: 'founders', prefixes: ['/founders/'],
    en: { eyebrow: 'Founders', title: 'Land your first customer', sub: 'A free 10-day course and field notes for founders who sell before they hire.', alt: 'MEDJAY for Founders: land your first customer' },
    ar: { eyebrow: 'المؤسسين', title: 'اكسب أول عميل ليك', sub: 'كورس مجاني 10 أيام وملاحظات للمؤسسين اللي بيبيعوا قبل ما يوظفوا.', alt: 'MEDJAY للمؤسسين: اكسب أول عميل ليك' },
  },
  {
    key: 'job-seekers', prefixes: ['/job-seekers/'],
    en: { eyebrow: 'Job Seekers', title: 'Get your first job in the UAE', sub: 'A free 5-day first-job course, CV and application guides, and a free CV rating.', alt: 'MEDJAY for Job Seekers: get your first job in the UAE' },
    ar: { eyebrow: 'الباحثين عن شغل', title: 'اشتغل أول شغلانة ليك في الإمارات', sub: 'كورس مجاني 5 أيام لأول شغلانة، وأدلة للـ CV والتقديم، وتقييم مجاني للـ CV.', alt: 'MEDJAY للباحثين عن شغل: اشتغل أول شغلانة ليك في الإمارات' },
  },
  {
    key: 'workshops', prefixes: ['/workshops/'],
    en: { eyebrow: 'Workshops', title: 'Live sales workshops for teams of 5 to 30', sub: '10 topics, delivered personally by Steven Saad in English or Arabic, online or at your site.', alt: 'MEDJAY Workshops: live sales workshops with Steven Saad for teams of 5 to 30' },
    ar: { eyebrow: 'الورش', title: 'ورش مبيعات لايف لفريقك كله', sub: '10 مواضيع بيقدمها ستيفن سعد بنفسه، بالعربي أو الإنجليزي، أونلاين أو عندكم في الموقع.', alt: 'ورش MEDJAY: ورش مبيعات لايف مع ستيفن سعد لفرق من 5 لـ 30' },
  },
  {
    // English only: the section has no Arabic pages.
    key: 'hospitality-courses', prefixes: ['/hospitality-courses/'],
    en: { eyebrow: 'Hospitality Courses', title: 'Free 5-day courses for hotel teams', sub: 'Front office, reservations, guest service, hotel sales, F&amp;B upselling and team leadership.', alt: 'MEDJAY Hospitality Courses: free 5-day courses for hotel teams' },
  },
  {
    key: 'books', prefixes: ['/books/'],
    en: { eyebrow: 'Books', title: 'Sales psychology, in writing', sub: 'A fast primer, the complete field playbook and a real estate edition.', alt: 'MEDJAY Books: sales psychology, in writing' },
    ar: { eyebrow: 'الكتب', title: 'سيكولوجية البيع، مكتوبة', sub: 'دليل سريع، وPlaybook ميداني كامل، ونسخة مخصوصة للعقارات.', alt: 'كتب MEDJAY: سيكولوجية البيع، مكتوبة' },
  },
  {
    key: 'about', prefixes: ['/info/'],
    en: { eyebrow: 'The Founder', title: 'Meet Steven Saad, founder of MEDJAY', sub: '10+ years in sales, 6+ years in training and 2,500+ learners in Arabic and English.', alt: 'Steven Saad, founder of MEDJAY and sales psychology trainer' },
    ar: { eyebrow: 'المؤسس', title: 'اتعرف على ستيفن سعد، مؤسس MEDJAY', sub: 'أكتر من 10 سنين في المبيعات، وأكتر من 6 سنين في التدريب، وأكتر من 2,500 متدرب.', alt: 'ستيفن سعد، مؤسس MEDJAY ومدرب سيكولوجية البيع' },
  },
  {
    // English only: /privacy/ has no Arabic page.
    key: 'privacy', prefixes: ['/privacy/'],
    en: { eyebrow: 'Privacy', title: 'Privacy Policy', sub: 'What medjay.pro collects, why, and how to ask for it to be deleted.', alt: 'MEDJAY Privacy Policy' },
  },
  {
    key: 'home', prefixes: ['/'],
    en: { eyebrow: 'Sales Psychology, Applied', title: 'Sales isn’t won by scripts. It’s won by understanding people.', sub: 'Psychology-driven sales training for real estate and distribution teams. Plus free courses.', alt: 'MEDJAY: sales psychology training for real estate and sales teams' },
    ar: { eyebrow: 'سيكولوجية البيع، عمليًا', title: 'البيع مش بالسكريبتات. البيع إنك تفهم الناس.', sub: 'تدريب بيع مبني على علم النفس لفرق العقارات والتوزيع. وكمان كورسات مجانية.', alt: 'MEDJAY: تدريب سيكولوجية البيع لفرق العقارات والمبيعات' },
  },
];

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

// Site path (no /ar prefix) -> section.
export function ogSectionFor(path) {
  const p = path.replace(/^\/ar(?=\/)/, '') || '/';
  return OG_SECTIONS.find((s) => s.prefixes.some((pre) => p.startsWith(pre)));
}

export function ogFor(path) {
  const ar = /^\/ar(\/|$)/.test(path);
  const s = ogSectionFor(ar ? (path.slice(3) || '/') : path);
  const t = (ar && s.ar) || s.en;
  return {
    key: s.key,
    url: `https://medjay.pro/assets/og/${s.key}${ar && s.ar ? '-ar' : ''}.jpg`,
    width: OG_WIDTH, height: OG_HEIGHT, alt: t.alt,
  };
}
