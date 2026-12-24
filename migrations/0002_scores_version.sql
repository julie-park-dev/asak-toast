-- 아삭 토스트 1.1.0: rank within a game version (faster cooking). Generated from functions/_lib/schema.ts; a unit test keeps them equal.

CREATE INDEX IF NOT EXISTS scores_version_rank ON scores (version, time_ms, total DESC, id);
