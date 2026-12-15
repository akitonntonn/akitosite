CREATE TABLE IF NOT EXISTS subscriptions (
 member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
 mode TEXT NOT NULL CHECK(mode IN ('test','live')),
 customer TEXT UNIQUE,
 state TEXT NOT NULL DEFAULT 'new',
 cancel_pending INTEGER NOT NULL DEFAULT 0,
 version INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE TABLE IF NOT EXISTS signup_limits (
 bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS signup_expiry ON signup_limits(expires);
