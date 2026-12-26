// The 10-day outline (#outline) on the 11 Advanced (Level 2) course pages,
// English and Arabic. The titles below are the day titles from the course
// files; every page must list them word for word, in order. The Arabic
// pages keep the English titles, because no Arabic day titles exist.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const OUTLINES = {
  'retail-sales-essentials': [
    'What Good Looks Like on the Floor',
    'Your Numbers: Reading Your Own Scorecard',
    'Opening on a Busy Floor',
    'Discovery for Hard Cases',
    'Presenting Value Against Online Prices',
    'Hard Objections and Price Requests',
    'Building the Basket Ethically',
    'Closing Harder Sales',
    'After-Sale, Returns and Repeat Customers',
    'Keeping the Job and Getting Promoted',
  ],
  'counter-sales-essentials': [
    'What Good Looks Like Now',
    'Reading Your Counter Numbers and Targets',
    'The Customer Who Escalates Over Your Head',
    'Hard Cases: Credit, Returns and Refusals',
    'The Customer Who Pushes Back on Price',
    'Cross-Team Work Beyond the Counter',
    'Quality Reviews of Your Own Counter Work',
    'Busy Hours: Queue, Phone and the Customer in Front of You',
    'Handling the Trade Customer and the Next Level',
    'Keeping the Job and Getting Promoted',
  ],
  'tele-sales-essentials': [
    'What Good Looks Like Now',
    'Reading Your Own Numbers Weekly',
    'Openers That Earn the Next Thirty Seconds',
    'Follow-Up and a Pipeline You Can Trust',
    'The Client Who Escalates on the Phone',
    'The Gap That Keeps Repeating',
    'Selling Hard Cases Without Pressure',
    'Cross-Team Work and Quality Reviews',
    'Working With the Next Level Up',
    'Keeping the Job and Getting Promoted',
  ],
  'b2b-sales-essentials': [
    'Your Baseline After the First Months',
    'Reading the Numbers Your Employer Sets',
    'Filling the Top of the List',
    'First-Contact Standard Under Pressure',
    'Discovery and the Deal That Stalls',
    'Objections and Price in the Real Week',
    'Several Decision Makers in One Deal',
    'Cross-Team Work and Quality Reviews',
    'Moving the Deal to a Decision',
    'Keeping the Job and Getting Promoted',
  ],
  'customer-service-essentials': [
    'What "Good" Looks Like After Onboarding',
    'Your Numbers, Explained',
    'Speed Without Shortcuts',
    'Saying No Without Losing the Customer',
    'Difficult Patterns',
    'Owning the Case Across Teams',
    'Retention and Cancellation Conversations',
    'Quality Reviews and Coaching',
    'Protecting Yourself and Your Job',
    'Getting Promoted',
  ],
  'call-center-essentials': [
    'What Good Looks Like Now',
    'Reading Your Own Numbers Week by Week',
    'Cold Transfers, Warm Transfers, Repeat Callers',
    'Working With Peers and Your Team Leader',
    'The Gap That Keeps Repeating',
    'When a Customer Escalates',
    'Callbacks and Outbound Calls You Own',
    'Your Quality Review, Read and Used',
    'Protecting the Job You Have',
    'Keeping the Job and Getting Promoted',
  ],
  'team-leader-essentials': [
    'Leading a Strong Team in Three Directions',
    "Reading Your Team's Scorecard",
    'One-to-Ones That Develop People',
    'Delegation, Onboarding and Bench Strength',
    'Feedback in Hard Cases',
    'Performance Gaps That Do Not Close',
    'Recurring Conflict and Team Tension',
    'Leading Through Change and Busy Periods',
    'Managing Up and Across',
    'Keeping the Job and Getting Promoted',
  ],
  'assistant-manager-essentials': [
    'What Good Looks Like as an Assistant Manager',
    'Your Numbers: Reading Targets and Reports',
    'Running the Shift: Rotas, Cover and Busy Days',
    'Standards, Checks and Audits',
    'Coaching Team Leaders and Team Members',
    'Hard Conversations With Your Team',
    'Customer Escalations and Hard Calls',
    'Managing Up and Across',
    "Running the Store in the Manager's Absence",
    'Keeping the Job and Getting Promoted',
  ],
  'store-manager-essentials': [
    'The Baseline: What a Strong Store Manager Owns',
    "Reading the Store's Numbers in Plain Words",
    'Labor, Rotas and Making the Case for Hours',
    'Stock, Shrink and Standards That Hold on Audit Day',
    'Hiring and the First Weeks',
    'Leading Through Your Assistant Manager and Team Leaders',
    'Performance and Conduct Conversations That Do Not Close',
    'Significant Complaints, Incidents and the Disruption Plan',
    'Working With Your Area Manager and Head Office',
    'Sustaining Results, Developing a Successor and the Promotion Case',
  ],
  'area-manager-essentials': [
    'What Strong Looks Like Now',
    'Your Weekly Area Rhythm',
    'Reading the Numbers Your Employer Sets',
    'Hard Cases in Your Patch',
    'Cross-Team Work Beyond Your Units',
    'Quality Reviews That Decide Something',
    'When a Customer Escalates',
    'Coaching Managers Without Taking Over',
    'Protecting the Job You Have',
    'Staying Strong and Getting Promoted',
  ],
  'sales-manager-essentials': [
    'What Strong Looks Like Three Months In',
    'One-to-Ones That Change the Numbers',
    'Reading Your Own Targets and Reports',
    'Forecasting You Can Stand Behind',
    'Hard Cases: Performance and People',
    'Hard Cases: Customers and Escalations',
    'Working Across Teams to Get Results',
    'Quality Reviews and Team Meetings',
    'Protecting Your Job and Your Team',
    'Getting Promoted From Here',
  ],
};

const LANGS = {
  en: {
    dir: '../courses/advanced/',
    heading: "What you'll learn in the 10 days",
    item: (n, title) => `Day ${n}: ${title}`,
  },
  ar: {
    dir: '../ar/courses/advanced/',
    heading: 'هتتعلم إيه في الـ 10 أيام',
    item: (n, title) => `اليوم ${n}: <span lang="en" dir="ltr">${title}</span>`,
  },
};

const escapeHtml = (s) => s
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('outline titles cover 11 courses, 10 days each', () => {
  assert.equal(Object.keys(OUTLINES).length, 11);
  for (const [slug, titles] of Object.entries(OUTLINES)) assert.equal(titles.length, 10, slug);
});

for (const [lang, { dir, heading, item }] of Object.entries(LANGS)) {
  for (const [slug, titles] of Object.entries(OUTLINES)) {
    test(`${lang} ${slug}: #outline lists the 10 day titles, between #included and #buy`, () => {
      const html = readFileSync(new URL(`${dir}${slug}/index.html`, import.meta.url), 'utf8');

      const ids = [...html.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(ids.filter((id) => id === 'outline').length, 1, 'exactly one #outline section');
      const at = ids.indexOf('outline');
      assert.deepEqual(ids.slice(at - 1, at + 2), ['included', 'outline', 'buy']);

      const section = html.match(/<section id="outline">([\s\S]*?)<\/section>/)[1];
      assert.equal(section.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)[1], escapeHtml(heading));

      const lists = [...section.matchAll(/<ol class="check-list reveal">([\s\S]*?)<\/ol>/g)];
      assert.equal(lists.length, 1, 'one ordered list');
      const items = [...lists[0][1].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
      assert.deepEqual(items, titles.map((t, i) => item(i + 1, escapeHtml(t))));
    });
  }
}
