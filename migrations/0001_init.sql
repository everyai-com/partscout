CREATE TABLE IF NOT EXISTS offers_cache (
  vendor TEXT NOT NULL, mpn TEXT NOT NULL, fetched_at INTEGER NOT NULL, json TEXT NOT NULL,
  PRIMARY KEY (vendor, mpn)
);
CREATE TABLE IF NOT EXISTS boms (
  id TEXT PRIMARY KEY, name TEXT, created_at INTEGER NOT NULL, lines_json TEXT NOT NULL, picks_json TEXT
);
