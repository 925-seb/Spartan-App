import { randomBytes } from "node:crypto";
import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import { DAY } from "../clock.js";

export interface OrientationSession { id: number; code: string; name: string; leader_id: number | null; created_at: string; closes_at: string }

/** F-8 / US-09 AC1: a shareable sign-up link tagged to one orientation session. */
export function createSession(db: DB, clock: Clock, leaderId: number, name: string, windowDays = 14): OrientationSession {
  const code = randomBytes(6).toString("base64url");
  const created = clock.now();
  const closes = new Date(created.getTime() + windowDays * DAY);
  const id = Number(db.prepare("INSERT INTO orientation_sessions (code, name, leader_id, created_at, closes_at) VALUES (?,?,?,?,?)")
    .run(code, name, leaderId, created.toISOString(), closes.toISOString()).lastInsertRowid);
  return { id, code, name, leader_id: leaderId, created_at: created.toISOString(), closes_at: closes.toISOString() };
}

export type SessionLookup = { status: "open"; session: OrientationSession } | { status: "closed" } | { status: "unknown" };

/** US-09 AC2: the link closes after the session's 14-day window. */
export function lookupSession(db: DB, clock: Clock, code: string): SessionLookup {
  const s = db.prepare("SELECT * FROM orientation_sessions WHERE code=?").get(code) as OrientationSession | undefined;
  if (!s) return { status: "unknown" };
  if (clock.now().getTime() >= new Date(s.closes_at).getTime()) return { status: "closed" };
  return { status: "open", session: s };
}

export function sessionsForLeader(db: DB, leaderId: number) {
  return db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM users u WHERE u.orientation_session_id = s.id) AS signups
                     FROM orientation_sessions s WHERE leader_id=? ORDER BY created_at DESC`).all(leaderId) as unknown as (OrientationSession & { signups: number })[];
}
