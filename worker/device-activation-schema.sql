-- Apply to existing D1 database before deploying independent-auth.js.
CREATE TABLE IF NOT EXISTS app_device_invites (token_hash TEXT PRIMARY KEY, label TEXT NOT NULL, expires_at INTEGER NOT NULL, remaining INTEGER NOT NULL CHECK(remaining>=0), created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS app_device_sessions (token_hash TEXT PRIMARY KEY, invite_hash TEXT NOT NULL, label TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
