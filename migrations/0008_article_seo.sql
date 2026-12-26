-- Migration 0008: SEO titles and descriptions for the 13 English articles
--
-- Run ONCE in the D1 Console (Workers & Pages -> D1 -> medjay-articles ->
-- Console), AFTER the code of the same pull request is live, or with:
--   wrangler d1 execute medjay-articles --remote --file=migrations/0008_article_seo.sql
--
-- First copies the whole articles table to articles_backup_20261226, then
-- sets title and excerpt (the page <title>, H1 and meta description).
-- Slugs, content, audience and dates of publication are not touched. Two
-- articles keep their title and only get a new excerpt.
--
-- Running it twice is harmless: the backup is not overwritten and the
-- same values are written again.

CREATE TABLE IF NOT EXISTS articles_backup_20261226 AS SELECT * FROM articles;

UPDATE articles SET title = 'UAE CV Format: Write a CV That Gets Interviews', excerpt = 'The UAE CV format recruiters and screening software expect: headline, results, layout and a 10-second self-test. Then rate your CV free.', updated_at = datetime('now') WHERE slug = 'how-to-write-a-cv-that-gets-interviews-uae';

UPDATE articles SET title = 'Job Application Email: 2 Templates That Get Replies', excerpt = 'How to write a job application email that gets a reply: the subject line, a five-part body and two copy-ready templates for UAE jobs.', updated_at = datetime('now') WHERE slug = 'job-application-emails-that-get-replies';

UPDATE articles SET title = 'LinkedIn Profile Tips for UAE Job Seekers: 5 Fixes', excerpt = 'Five LinkedIn profile fixes UAE recruiters filter on: headline, photo, About, experience that matches your CV, and proof they can check.', updated_at = datetime('now') WHERE slug = 'fix-your-linkedin-profile-before-you-apply';

UPDATE articles SET title = 'New Agent Training After Your Real Estate License', excerpt = 'Newly licensed in the US? What pre-licensing leaves out, what new agents must learn in year one, and how to choose post-license training.', updated_at = datetime('now') WHERE slug = 'real-estate-sales-training-usa-after-license';

UPDATE articles SET title = 'UAE Real Estate Sales Training: Formats and Prices', excerpt = 'Real estate sales training in the UAE compared: the four formats, what each costs, and four questions to ask before you pay for any course.', updated_at = datetime('now') WHERE slug = 'sales-training-real-estate-brokers-uae-buyers-guide';

UPDATE articles SET title = 'Real Estate Sales Training in Dubai After RERA', excerpt = 'Passed the RERA exam? What it covers, what it leaves out, and how new Dubai brokers choose real estate sales training for their first months.', updated_at = datetime('now') WHERE slug = 'real-estate-sales-training-dubai-after-rera';

UPDATE articles SET title = 'First Month at a New Job: How to Prove Yourself', excerpt = 'Your first month at a new job: move from learning to contributing, set 30-day goals with your manager, and pace yourself so you last.', updated_at = datetime('now') WHERE slug = 'first-month-at-work-how-to-prove-yourself';

UPDATE articles SET title = 'First Week at a New Job: How to Settle In', excerpt = 'Your first week at a new job: learn the systems, deliver one small win, and end the week knowing exactly what your manager expects.', updated_at = datetime('now') WHERE slug = 'first-week-at-work-how-to-settle-in';

UPDATE articles SET title = 'First Day at a New Job: What to Do and Avoid', excerpt = 'Your first day at a new job is a listening day. What to do in the first hours, what to avoid, and how to end day one with people on your side.', updated_at = datetime('now') WHERE slug = 'first-day-at-work-what-to-do';

UPDATE articles SET excerpt = 'Just got your real estate license? What pre-licensing leaves out, what the first two years really look like, and what to learn first.', updated_at = datetime('now') WHERE slug = 'what-happens-after-you-get-your-real-estate-license';

UPDATE articles SET excerpt = 'How to become a real estate agent in Dubai in 5 steps: join a licensed brokerage, take the course, pass the RERA exam, get your broker card.', updated_at = datetime('now') WHERE slug = 'how-to-become-a-real-estate-agent-in-dubai';

UPDATE articles SET title = '"Create a Need": The Most Dangerous Words in Sales', excerpt = 'Why "create a need" turns selling into misleading, how chasing targets at any cost breaks trust, and what honest sales psychology does instead.', updated_at = datetime('now') WHERE slug = 'the-most-dangerous-words-in-sales';

UPDATE articles SET title = 'Batman or Superman? Dreams vs Goals in Sales', excerpt = 'Dreams are easy; goals are long and hard. How to tell the difference, and why real progress in sales starts with basic needs, step by step.', updated_at = datetime('now') WHERE slug = 'batman-or-superman';

-- Check (should return 13 rows with the new titles):
--   SELECT slug, title, excerpt FROM articles WHERE published = 1 ORDER BY id;

-- Rollback (restores title, excerpt and content from the backup; any
-- edit made to those three columns after the migration is lost):
--   UPDATE articles SET
--     title = (SELECT b.title FROM articles_backup_20261226 b WHERE b.id = articles.id),
--     excerpt = (SELECT b.excerpt FROM articles_backup_20261226 b WHERE b.id = articles.id),
--     content = (SELECT b.content FROM articles_backup_20261226 b WHERE b.id = articles.id),
--     updated_at = datetime('now')
--   WHERE id IN (SELECT id FROM articles_backup_20261226);
-- Once you are happy with the result, the backup can be removed:
--   DROP TABLE articles_backup_20261226;
