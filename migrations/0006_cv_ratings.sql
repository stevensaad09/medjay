-- Migration 0006: Rate Your CV rating log (additive)
--
-- Run ONCE, BEFORE deploying the Rate Your CV endpoint, in the D1
-- Console (Workers & Pages -> D1 -> medjay-articles -> Console), or with:
--   wrangler d1 execute medjay-articles --remote --file=migrations/0006_cv_ratings.sql
--
-- One row per delivered CV rating. PRIVACY BY DESIGN: the table holds
-- ONLY the email, the score and the date — never the uploaded file and
-- never any CV text. The endpoint uses the rows for its two guards:
-- one rating per email per week, and a hard cap of 100 ratings a day.

CREATE TABLE IF NOT EXISTS cv_ratings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 10),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cv_ratings_email_created ON cv_ratings(email, created_at);
CREATE INDEX IF NOT EXISTS idx_cv_ratings_created ON cv_ratings(created_at);

-- Rollback (run this line to undo the migration):
--   DROP TABLE IF EXISTS cv_ratings;
