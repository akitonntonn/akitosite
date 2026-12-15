CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK(plan IN ('owner','pro','inactive')),
  paid_until INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS records (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sandbox_customers (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  customer TEXT NOT NULL UNIQUE
);
