-- Separate storage; does not modify matches, team templates or protected reports.
CREATE TABLE IF NOT EXISTS obs_overlay_state (
 owner_id TEXT PRIMARY KEY NOT NULL,
 token TEXT NOT NULL UNIQUE,
 controller TEXT NOT NULL DEFAULT '',
 payload TEXT,
 updated_at INTEGER NOT NULL DEFAULT 0
);
