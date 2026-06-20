CREATE TABLE IF NOT EXISTS consultas (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  query TEXT NOT NULL,
  respuesta TEXT NOT NULL,
  fuentes TEXT NOT NULL DEFAULT '[]',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  rag_chunks_count INTEGER NOT NULL DEFAULT 0,
  model TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_consultas_user_created ON consultas(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS usage_monthly (
  user_id TEXT NOT NULL,
  month_key TEXT NOT NULL,
  total_cost_usd REAL NOT NULL DEFAULT 0,
  consultas_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, month_key)
);

CREATE TABLE IF NOT EXISTS user_entitlements (
  user_id TEXT PRIMARY KEY,
  limit_usd REAL NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS terminal_sessions (
  user_id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
