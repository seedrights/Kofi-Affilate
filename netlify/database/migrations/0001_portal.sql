CREATE TABLE IF NOT EXISTS affiliates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  referral_code VARCHAR(2) NOT NULL UNIQUE CHECK (referral_code ~ '^S[1-6]$'),
  access_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  message_id TEXT PRIMARY KEY,
  affiliate_id INTEGER REFERENCES affiliates(id),
  referral_code VARCHAR(2),
  supporter_name TEXT NOT NULL DEFAULT 'Private supporter',
  amount DOUBLE PRECISION NOT NULL,
  currency VARCHAR(3) NOT NULL,
  event_time TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'unverified', 'excluded')),
  transaction_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS click_events (
  id SERIAL PRIMARY KEY,
  affiliate_id INTEGER NOT NULL REFERENCES affiliates(id),
  clicked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS affiliate_sessions (
  token_hash TEXT PRIMARY KEY,
  affiliate_id INTEGER NOT NULL REFERENCES affiliates(id),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS affiliate_login_attempts (
  id SERIAL PRIMARY KEY,
  referral_code VARCHAR(2) NOT NULL,
  bucket BIGINT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  UNIQUE (referral_code, bucket)
);

CREATE TABLE IF NOT EXISTS portal_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_audit (
  id SERIAL PRIMARY KEY,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  subject_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL
);

INSERT INTO affiliates (referral_code, name, access_hash, active, created_at)
VALUES
  ('S1', 'Anshu Portal', '5dc5e603582ab871ada1df2c001d6ce9:5c8f6a956509ba46c8e0fe67015bca963e184c25df6b87478ce4c9b01a8acd8c', 1, NOW()::text),
  ('S2', 'Badal Portal', '4a781365db285f33748a7e42eff4bcb2:80ba931283bba6ca9948b37042c5b972412ee89b67f8951ed5b0086e71592e1f', 1, NOW()::text),
  ('S3', 'Alom Portal', '0a3042fc3b78a55e9de4d08ee5151f24:48ec9301ef62a9c1a0f28f80680b7a5cfd34489dad6922b2beedf7e2b3a70551', 1, NOW()::text),
  ('S4', 'Vacant — S4', '!pending!', 0, NOW()::text),
  ('S5', 'Vacant — S5', '!pending!', 0, NOW()::text),
  ('S6', 'Vacant — S6', '!pending!', 0, NOW()::text)
ON CONFLICT (referral_code) DO NOTHING;

INSERT INTO portal_settings (key, value, updated_at)
VALUES ('kofi_url', 'https://ko-fi.com/seedgarden', NOW()::text)
ON CONFLICT (key) DO NOTHING;
