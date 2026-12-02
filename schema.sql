-- Cấu trúc cơ sở dữ liệu Cloudflare D1 (SQLite nguyên tử, chống hack & chống trừ/cộng trùng Ví Xu)
-- Chạy lệnh khởi tạo trên Cloudflare D1:
-- wrangler d1 execute lut_store_db --file=./schema.sql

CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'vip')),
  xu_balance INTEGER NOT NULL DEFAULT 0 CHECK (xu_balance >= 0),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (email) REFERENCES users(email) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS owned_luts (
  email TEXT NOT NULL,
  lut_id TEXT NOT NULL,
  purchased_at INTEGER NOT NULL,
  PRIMARY KEY (email, lut_id),
  FOREIGN KEY (email) REFERENCES users(email) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS topup_intents (
  code TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expected_vnd INTEGER NOT NULL CHECK (expected_vnd >= 10000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  paid_vnd INTEGER NOT NULL DEFAULT 0,
  credited_xu INTEGER NOT NULL DEFAULT 0,
  sepay_tx_id TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  FOREIGN KEY (email) REFERENCES users(email) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sepay_transactions (
  tx_id TEXT PRIMARY KEY,
  code TEXT,
  amount INTEGER NOT NULL,
  raw_content TEXT,
  processed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS xu_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  delta_xu INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_code TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS download_nonces (
  nonce_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  lut_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS direct_orders (
  code TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  lut_ids_json TEXT NOT NULL,
  expected_vnd INTEGER NOT NULL CHECK (expected_vnd > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  paid_vnd INTEGER NOT NULL DEFAULT 0,
  sepay_tx_id TEXT,
  dl_claimed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_topup_email ON topup_intents(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_email ON sessions(email);
