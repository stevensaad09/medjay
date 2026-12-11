// Social (Open Graph) image sections. Not a route: exports no onRequest
// handlers. Single source for the image wording (tools/og-images.mjs),
// for which image each static page gets (tools/seo-build.mjs) and for
// the article Function. Order matters: the first prefix match wins.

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
  const t = ar ? s.ar : s.en;
  return {
    url: `https://medjay.pro/assets/og/${s.key}${ar ? '-ar' : ''}.jpg`,
    width: OG_WIDTH, height: OG_HEIGHT, alt: t.alt,
  };
}
