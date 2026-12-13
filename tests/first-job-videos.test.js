// Your First Job in the UAE: one public YouTube video per day, embedded
// on the course page (5 day buttons) and on each day page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const DAYS = [
  [1, 'Choose Your Target', '8LQb7nsXw7U'],
  [2, 'The CV That Gets Interviews', 'b3hUdKy0rko'],
  [3, 'Applications That Get Replies', 'Vo7R9JoR7J8'],
  [4, 'Win the Interview', 'GKGBCSOP_fo'],
  [5, 'Close the Deal', '-51naWjLAtE'],
];

test('course page embeds all 5 day videos with day buttons and playlist link', () => {
  const html = read('job-seekers/first-job/index.html');
  for (const [n, title, vid] of DAYS) {
    assert.ok(html.includes(`data-vid="${vid}"`), `missing video ${vid}`);
    assert.ok(html.includes(`Day ${n}: ${title}`), `missing Day ${n} button`);
  }
  assert.ok(html.includes('https://www.youtube.com/playlist?list=PLbJNLC8ct-NM'));
  assert.ok(!html.includes('There are no videos'), 'stale text-course copy');
});

for (const [n, title, vid] of DAYS) {
  test(`day ${n} page embeds its own video`, () => {
    const html = read(`job-seekers/first-job/day-${n}/index.html`);
    assert.ok(html.includes(`class="yt-facade" data-vid="${vid}"`));
    assert.ok(html.includes(`https://www.youtube.com/watch?v=${vid}`));
    for (const [, , other] of DAYS) {
      if (other !== vid) assert.ok(!html.includes(`data-vid="${other}"`), `wrong video ${other} on day ${n}`);
    }
  });
}
