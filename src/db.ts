import { DatabaseSync } from "node:sqlite";

export type DB = DatabaseSync;

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  email           TEXT NOT NULL UNIQUE,
  verified        INTEGER NOT NULL DEFAULT 0,
  role            TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','leader','admin')),
  -- Zero-public-profile (C-1): every field is voluntary and only shown to verified, matched peers.
  display_name    TEXT,
  major           TEXT,
  student_type    TEXT CHECK (student_type IN ('freshman','transfer') OR student_type IS NULL),
  show_name       INTEGER NOT NULL DEFAULT 1,
  show_major      INTEGER NOT NULL DEFAULT 0,
  show_type       INTEGER NOT NULL DEFAULT 0,
  matching_opt_in INTEGER NOT NULL DEFAULT 1,
  -- F-9: direct messages are off until the student opts in.
  messaging_opt_in INTEGER NOT NULL DEFAULT 0,
  -- Set by the Directory Administrator after a report; blocks sending until lifted.
  messaging_suspended INTEGER NOT NULL DEFAULT 0,
  -- 1 once the student saved a matching profile (1-10 interests); 0 after Skip (US-01 AC3).
  has_profile     INTEGER NOT NULL DEFAULT 0,
  orientation_session_id INTEGER REFERENCES orientation_sessions(id) ON DELETE SET NULL,
  -- Only set for the reviewer demo account; students sign in with their SJSU email link (F-4).
  password_hash   TEXT,
  created_at      TEXT NOT NULL,
  verified_at     TEXT
);

CREATE TABLE IF NOT EXISTS user_interests (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  interest_id TEXT NOT NULL,
  PRIMARY KEY (user_id, interest_id)
);
CREATE INDEX IF NOT EXISTS idx_user_interests_interest ON user_interests(interest_id);

-- F-4: single-use verification tokens; only a SHA-256 hash is stored.
CREATE TABLE IF NOT EXISTS verification_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  used_at    TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf       TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resources (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  location    TEXT NOT NULL,
  description TEXT NOT NULL,
  url         TEXT,
  archived    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resource_tags (
  resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  interest_id TEXT NOT NULL,
  PRIMARY KEY (resource_id, interest_id)
);

-- F-5: ratings carry no rater identity. pair_hash is a keyed HMAC used only to stop
-- the same pair being counted twice; it cannot be reversed to a name or email.
CREATE TABLE IF NOT EXISTS match_ratings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pair_hash  TEXT NOT NULL UNIQUE,
  relevant   INTEGER NOT NULL,
  shared_interest_count INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

-- F-8: orientation sign-up links.
CREATE TABLE IF NOT EXISTS orientation_sessions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  code       TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  leader_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  closes_at  TEXT NOT NULL
);

-- F-9 direct messaging between mutually matched, opted-in students.
CREATE TABLE IF NOT EXISTS messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body         TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  read_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, recipient_id, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_id, read_at);

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);

-- Reports keep only the reported message text and a reason, for the Directory Administrator to review.
CREATE TABLE IF NOT EXISTS message_reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER REFERENCES messages(id) ON DELETE SET NULL,
  sender_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body       TEXT NOT NULL,
  reason     TEXT NOT NULL,
  created_at TEXT NOT NULL,
  resolved   INTEGER NOT NULL DEFAULT 0
);

-- KR1 pilot measurement: anonymous, aggregate onboarding activity (no user id).
CREATE TABLE IF NOT EXISTS activity_events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  type       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_type ON activity_events(type, created_at);
`;

export function openDb(path: string): DB {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** Additive migrations for databases created by earlier versions. */
function migrate(db: DB) {
  const cols = (db.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("password_hash")) db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT");
  if (!cols.includes("messaging_opt_in")) db.exec("ALTER TABLE users ADD COLUMN messaging_opt_in INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("messaging_suspended")) db.exec("ALTER TABLE users ADD COLUMN messaging_suspended INTEGER NOT NULL DEFAULT 0");
}

/** Run fn inside a transaction. */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
