/**
 * D1 schema, one entry per file in migrations/ (a unit test keeps them equal): run the files in order
 * once in the D1 console; the functions also run them (all IF NOT EXISTS) once per isolate, so a fresh
 * local `wrangler pages dev` database works without a separate step.
 */
const V0001 = [
  `CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname TEXT NOT NULL,
  time_ms INTEGER NOT NULL,
  total INTEGER NOT NULL,
  orders TEXT NOT NULL,
  trashed INTEGER NOT NULL,
  version TEXT NOT NULL,
  ip_hash TEXT,
  created_at INTEGER NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS scores_rank ON scores (time_ms, total DESC, id)`,
  `CREATE INDEX IF NOT EXISTS scores_created ON scores (created_at)`,
  `CREATE TABLE IF NOT EXISTS attempts (
  ip_hash TEXT NOT NULL,
  at INTEGER NOT NULL
)`,
  `CREATE INDEX IF NOT EXISTS attempts_ip_at ON attempts (ip_hash, at)`,
]

/** 1.1.0: the ranking is per game version (faster cooking), so rank within a version. */
const V0002 = [`CREATE INDEX IF NOT EXISTS scores_version_rank ON scores (version, time_ms, total DESC, id)`]

export const MIGRATIONS: Record<string, readonly string[]> = {
  '0001_scores.sql': V0001,
  '0002_scores_version.sql': V0002,
}

export const SCHEMA = Object.values(MIGRATIONS).flat()

export const migrationSql = (file: string) => MIGRATIONS[file].map((s) => s + ';').join('\n\n') + '\n'
