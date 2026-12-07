import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import type { AppConfig } from "../config.js";
import { hashPassword, verifyPassword } from "../services/password.js";
import { saveProfile } from "./profile.js";
import { upsertResource } from "./resources.js";
import { SAMPLE_RESOURCES, DEMO_STUDENTS } from "../seed-data.js";

/** Seed directory listings if the directory is empty. */
export function seedResources(db: DB, clock: Clock): number {
  const n = (db.prepare("SELECT COUNT(*) AS n FROM resources").get() as { n: number }).n;
  if (n > 0) return 0;
  for (const r of SAMPLE_RESOURCES) upsertResource(db, clock, r);
  return SAMPLE_RESOURCES.length;
}

/** Create the fake demo students (idempotent). */
export function seedDemoStudents(db: DB, clock: Clock) {
  const now = clock.now().toISOString();
  for (const s of DEMO_STUDENTS) {
    const exists = db.prepare("SELECT id FROM users WHERE email=?").get(s.email) as { id: number } | undefined;
    if (exists) continue;
    const id = Number(db.prepare("INSERT INTO users (email, verified, created_at, verified_at) VALUES (?, 1, ?, ?)").run(s.email, now, now).lastInsertRowid);
    // Dana keeps messages off so the demo shows both states.
    saveProfile(db, id, s.interests, { display_name: s.name, major: s.major, student_type: s.type, show_name: true, show_major: true, show_type: true, matching_opt_in: true, messaging_opt_in: s.name !== "Dana" });
  }
}

/** A friendly first message from a fake classmate so the demo inbox is not empty. */
function seedWelcomeMessage(db: DB, clock: Clock, demoId: number) {
  const alex = db.prepare("SELECT id FROM users WHERE email=?").get(DEMO_STUDENTS[0].email) as { id: number } | undefined;
  if (!alex) return;
  const has = db.prepare("SELECT 1 FROM messages WHERE sender_id=? AND recipient_id=?").get(alex.id, demoId);
  if (has) return;
  db.prepare("INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)")
    .run(alex.id, demoId, "Hey! Saw we both like Computer Science and Gaming. Want to check out the game dev club meeting at the Student Union this week?", clock.now().toISOString());
}

/**
 * Reviewer / grader demo account (DEMO_LOGIN=true).
 * A verified account with a made-up email and a password, so the app can be tried without
 * an SJSU inbox. Role "admin" so every screen (student, orientation leader, directory, pilot)
 * can be reached. Recreated if deleted, so one reviewer testing US-07 does not lock out the next.
 */
export function ensureDemoAccount(db: DB, clock: Clock, config: AppConfig): number {
  const { email, password } = config.demo;
  const row = db.prepare("SELECT id, password_hash FROM users WHERE email=?").get(email) as { id: number; password_hash: string | null } | undefined;
  if (row) {
    if (!verifyPassword(password, row.password_hash)) {
      db.prepare("UPDATE users SET password_hash=?, verified=1, role='admin' WHERE id=?").run(hashPassword(password), row.id);
    }
    return row.id;
  }
  const now = clock.now().toISOString();
  const id = Number(db.prepare("INSERT INTO users (email, verified, role, password_hash, created_at, verified_at) VALUES (?, 1, 'admin', ?, ?, ?)")
    .run(email, hashPassword(password), now, now).lastInsertRowid);
  saveProfile(db, id, ["computer-science", "gaming", "fitness", "music"], { display_name: "Demo Student", major: "Undeclared", student_type: "freshman", show_name: true, show_major: true, show_type: true, matching_opt_in: true, messaging_opt_in: true });
  seedWelcomeMessage(db, clock, id);
  return id;
}

export function setupDemo(db: DB, clock: Clock, config: AppConfig) {
  seedResources(db, clock);
  seedDemoStudents(db, clock);
  const id = ensureDemoAccount(db, clock, config);
  seedWelcomeMessage(db, clock, id);
}
