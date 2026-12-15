CREATE TABLE IF NOT EXISTS login_credentials (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL
);
