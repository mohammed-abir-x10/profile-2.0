-- Run this once in the Neon SQL Editor.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(30)  NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  role          VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username));

CREATE TABLE IF NOT EXISTS works (
  id          SERIAL PRIMARY KEY,
  title       VARCHAR(150) NOT NULL,
  type        VARCHAR(40)  NOT NULL,
  description TEXT         NOT NULL,
  link        VARCHAR(255),
  image       TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS comments (
  id         SERIAL PRIMARY KEY,
  work_id    INT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       VARCHAR(1000) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gen_log (
  id         SERIAL PRIMARY KEY,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS login_fails (
  id         SERIAL PRIMARY KEY,
  ident      VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_fails_ident ON login_fails (ident, created_at);


-- Community profile and esports features (safe to run more than once).
ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name VARCHAR(60);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS password_resets_user ON password_resets(user_id, expires_at);
CREATE TABLE IF NOT EXISTS esports_results (
  id SERIAL PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  category VARCHAR(20) NOT NULL CHECK (category IN ('Tournament','Scrim')),
  match_name VARCHAR(150) NOT NULL,
  team_name VARCHAR(150),
  result VARCHAR(500) NOT NULL,
  played_at TIMESTAMPTZ NOT NULL,
  image_url TEXT,
  video_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- Online chess rooms. Run this migration in Neon SQL Editor.
CREATE TABLE IF NOT EXISTS chess_rooms (
  id SERIAL PRIMARY KEY,
  room_code VARCHAR(8) NOT NULL UNIQUE,
  white_user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  black_user_id INT REFERENCES users(id) ON DELETE SET NULL,
  fen TEXT NOT NULL,
  pgn TEXT NOT NULL DEFAULT '',
  status VARCHAR(16) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','active','finished')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chess_rooms_updated ON chess_rooms(updated_at DESC);

-- Esports team identity and roster. Safe to run more than once.
CREATE TABLE IF NOT EXISTS esports_team_settings (
  id INT PRIMARY KEY CHECK (id=1),
  team_name VARCHAR(100) NOT NULL,
  logo_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS esports_roster (
  id SERIAL PRIMARY KEY,
  real_name VARCHAR(100) NOT NULL,
  in_game_name VARCHAR(60) NOT NULL,
  uid VARCHAR(50) NOT NULL,
  member_role VARCHAR(60) NOT NULL DEFAULT 'Player',
  photo_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  contact_email VARCHAR(120),
  contact_phone VARCHAR(40),
  private_notes VARCHAR(1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS esports_roster_active ON esports_roster(is_active, created_at);

-- Free Fire scoreboard extraction, edit support, and admin-only scrim slot price.
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS slot_price VARCHAR(60);
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS placement INT;
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS kills INT;
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS total_points INT;
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS is_booyah BOOLEAN NOT NULL DEFAULT false;


-- Scrim scoreboard MP/PLC fields and private finance ledger. Run once in Neon SQL Editor.
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS plc_points INT;
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS match_played INT NOT NULL DEFAULT 1;
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS booyah_count INT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS esports_scrim_finance (
  id SERIAL PRIMARY KEY,
  scrim_name VARCHAR(150) NOT NULL,
  played_at DATE NOT NULL DEFAULT CURRENT_DATE,
  slot_price NUMERIC(12,2) NOT NULL CHECK (slot_price >= 0),
  slots_taken INT NOT NULL CHECK (slots_taken >= 0),
  total_income NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_income >= 0),
  total_cost NUMERIC(14,2) GENERATED ALWAYS AS (slot_price * slots_taken) STORED,
  notes VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS esports_scrim_finance_date ON esports_scrim_finance(played_at DESC);

-- Finance revenue/profit reporting migration (safe to run more than once).
ALTER TABLE esports_scrim_finance ADD COLUMN IF NOT EXISTS total_income NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_income >= 0);

-- Per-match / scrim playing lineup (safe to run more than once).
ALTER TABLE esports_results ADD COLUMN IF NOT EXISTS played_by TEXT;
