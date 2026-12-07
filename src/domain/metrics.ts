import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import { relevanceReport } from "./ratings.js";

/** Anonymous onboarding activity events used to measure KR1 (no user id is stored). */
export type ActivityType =
  | "registered" | "verified" | "profile_saved" | "profile_skipped"
  | "matches_viewed" | "match_opened" | "resources_viewed" | "recommendations_viewed" | "profile_deleted"
  | "message_sent";

export function track(db: DB, clock: Clock, type: ActivityType) {
  db.prepare("INSERT INTO activity_events (type, created_at) VALUES (?, ?)").run(type, clock.now().toISOString());
}

/** Weekly counts by event type for the 8-week pilot dashboard. */
export function pilotReport(db: DB) {
  const weekly = db.prepare(`
    SELECT strftime('%Y-W%W', created_at) AS week, type, COUNT(*) AS n
    FROM activity_events GROUP BY week, type ORDER BY week`).all() as { week: string; type: string; n: number }[];
  const totals = db.prepare("SELECT type, COUNT(*) AS n FROM activity_events GROUP BY type").all() as { type: string; n: number }[];
  const users = db.prepare(`SELECT COUNT(*) AS total, SUM(verified) AS verified, SUM(has_profile) AS profiles,
                              SUM(CASE WHEN has_profile=1 AND matching_opt_in=1 THEN 1 ELSE 0 END) AS matchable FROM users`).get() as any;
  return { weekly, totals: Object.fromEntries(totals.map((t) => [t.type, t.n])), users, relevance: relevanceReport(db) };
}
