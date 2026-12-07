import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import { DAY, HOUR } from "../clock.js";

/** Data minimisation: drop expired sessions, used/expired tokens, and accounts never verified within 7 days. */
export function purge(db: DB, clock: Clock) {
  const now = clock.now();
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now.toISOString());
  db.prepare("DELETE FROM verification_tokens WHERE used_at IS NOT NULL OR created_at < ?").run(new Date(now.getTime() - 2 * DAY).toISOString());
  db.prepare("DELETE FROM users WHERE verified = 0 AND created_at < ?").run(new Date(now.getTime() - 7 * DAY).toISOString());
}

export function startPurgeJob(db: DB, clock: Clock) {
  purge(db, clock);
  return setInterval(() => purge(db, clock), HOUR).unref();
}
