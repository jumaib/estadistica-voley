-- Private isolated OBS artwork. No original photos, no match or statistical data.
CREATE TABLE IF NOT EXISTS obs_avatar_assets (
  owner_id TEXT NOT NULL, asset_id TEXT NOT NULL, pose INTEGER NOT NULL CHECK(pose IN (1,2)),
  data TEXT NOT NULL, PRIMARY KEY(owner_id,asset_id,pose)
);
CREATE TABLE IF NOT EXISTS obs_avatar_roster (owner_id TEXT PRIMARY KEY, payload TEXT NOT NULL);
