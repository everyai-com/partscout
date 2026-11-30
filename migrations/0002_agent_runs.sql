CREATE TABLE IF NOT EXISTS agent_runs (
  vendor TEXT NOT NULL, mpn TEXT NOT NULL, run_id TEXT NOT NULL, started_at INTEGER NOT NULL, status TEXT NOT NULL, note TEXT,
  PRIMARY KEY (vendor, mpn)
);
