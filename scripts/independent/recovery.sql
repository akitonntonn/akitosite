CREATE TABLE IF NOT EXISTS verified_recovery (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS recovery_links (
  token_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL,
  credential_salt TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('verify','reset')),
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS recovery_member ON recovery_links(member_id);
CREATE INDEX IF NOT EXISTS recovery_expiry ON recovery_links(expires);
CREATE TRIGGER IF NOT EXISTS invalidate_recovery AFTER UPDATE OF salt,email_hash ON login_credentials
BEGIN
  DELETE FROM recovery_links WHERE member_id=NEW.member_id;
  DELETE FROM verified_recovery WHERE member_id=NEW.member_id AND email_hash<>NEW.email_hash;
END;
