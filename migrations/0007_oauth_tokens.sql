-- Migration 0007: OAuth refresh tokens for third-party APIs (additive)
--
-- ALREADY APPLIED in production (created by the owner, Dec 2026). This
-- file documents the schema and lets the test D1 shim build it; running
-- it again is harmless (IF NOT EXISTS).
--
-- One row per service. 'zoho_campaigns' is written once by the
-- temporary /api/zoho-exchange endpoint and read by
-- functions/_lib/zoho-campaigns.js for the Rate Your CV consent list
-- adds. refresh_token is a secret: never select it into logs or
-- responses.

CREATE TABLE IF NOT EXISTS oauth_tokens (
  service TEXT PRIMARY KEY,
  refresh_token TEXT NOT NULL,
  jobs_listkey TEXT,
  courses_listkey TEXT,
  updated_at TEXT NOT NULL
);
