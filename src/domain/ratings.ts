import { createHmac } from "node:crypto";
import type { DB } from "../db.js";
import type { Clock } from "../clock.js";

/**
 * F-5 / US-06: store a relevance rating with no rater identity.
 * The pair hash is a keyed one-way HMAC that only prevents double counting.
 * A re-rating of the same pair replaces the earlier answer.
 */
export function rateMatch(db: DB, clock: Clock, secret: string, raterId: number, peerId: number, relevant: boolean, sharedCount: number) {
  const pair = createHmac("sha256", secret).update(`${raterId}:${peerId}`).digest("hex");
  db.prepare(`INSERT INTO match_ratings (pair_hash, relevant, shared_interest_count, created_at) VALUES (?,?,?,?)
              ON CONFLICT(pair_hash) DO UPDATE SET relevant=excluded.relevant, created_at=excluded.created_at`)
    .run(pair, relevant ? 1 : 0, sharedCount, clock.now().toISOString());
}

/** NFR04 / PM-1: KR2 relevance rate. Target >= 85% from >= 100 ratings. */
export function relevanceReport(db: DB, since?: string) {
  const r = db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(relevant),0) AS relevant FROM match_ratings ${since ? "WHERE created_at >= ?" : ""}`)
    .get(...(since ? [since] : [])) as { total: number; relevant: number };
  const rate = r.total ? r.relevant / r.total : 0;
  return { total: r.total, relevant: r.relevant, rate, meetsTarget: r.total >= 100 && rate >= 0.85 };
}
