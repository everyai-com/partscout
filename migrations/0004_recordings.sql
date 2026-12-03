CREATE TABLE IF NOT EXISTS recordings (
  sid TEXT PRIMARY KEY, started INTEGER NOT NULL, last INTEGER NOT NULL, chunks INTEGER DEFAULT 0, bytes INTEGER DEFAULT 0,
  country TEXT, device TEXT, ref TEXT, w INTEGER, h INTEGER
);
CREATE INDEX IF NOT EXISTS recordings_started ON recordings(started);
