CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY, started INTEGER NOT NULL, last INTEGER NOT NULL, duration_ms INTEGER DEFAULT 0,
  ref TEXT, country TEXT, device TEXT, ua TEXT, bot INTEGER DEFAULT 0, pages INTEGER DEFAULT 1, actions INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sessions_started ON sessions(started);
CREATE TABLE IF NOT EXISTS events (ts INTEGER NOT NULL, name TEXT NOT NULL, sid TEXT, country TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS events_ts ON events(ts);
