-- 아삭 토스트 ranking (Cloudflare D1). Generated from functions/_lib/schema.ts; a unit test keeps them equal.

CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT NOT NULL,
  time_ms INTEGER NOT NULL,
  total INTEGER NOT NULL,
  orders TEXT NOT NULL,
  trashed INTEGER NOT NULL,
  version TEXT NOT NULL,
  ip_hash TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS scores_rank ON scores (time_ms, total DESC, id);

CREATE INDEX IF NOT EXISTS scores_created ON scores (created_at);

CREATE TABLE IF NOT EXISTS attempts (
  ip_hash TEXT NOT NULL,
  at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS attempts_ip_at ON attempts (ip_hash, at);
