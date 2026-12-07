import type { DB } from "../db.js";

export interface PeerCard {
  id: number;
  shared: string[];
  sharedCount: number;
  name: string | null;
  major: string | null;
  studentType: string | null;
  /** The peer accepts direct messages (F-9). */
  acceptsMessages: boolean;
}

/**
 * F-2 privacy-first, rule-based matching (no AI, C-4).
 * Candidates must be verified, opted in, hold a saved matching profile, and share >= 1 interest.
 * Ranked by number of shared interests. Only fields each peer allows are returned.
 */
export function findMatches(db: DB, userId: number, limit = 50): PeerCard[] {
  const me = db.prepare("SELECT has_profile FROM users WHERE id=?").get(userId) as { has_profile: number } | undefined;
  if (!me || !me.has_profile) return [];
  const rows = db.prepare(`
    SELECT u.id, u.display_name, u.major, u.student_type, u.show_name, u.show_major, u.show_type, u.messaging_opt_in,
           COUNT(*) AS shared_count, GROUP_CONCAT(theirs.interest_id) AS shared
    FROM user_interests mine
    JOIN user_interests theirs ON theirs.interest_id = mine.interest_id AND theirs.user_id <> mine.user_id
    JOIN users u ON u.id = theirs.user_id
    WHERE mine.user_id = ? AND u.verified = 1 AND u.matching_opt_in = 1 AND u.has_profile = 1
      AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = mine.user_id AND b.blocked_id = u.id)
                                             OR (b.blocker_id = u.id AND b.blocked_id = mine.user_id))
    GROUP BY u.id
    ORDER BY shared_count DESC, u.id ASC
    LIMIT ?`).all(userId, limit) as any[];
  return rows.map(toCard);
}

/** A single match, only if the peer currently qualifies (deleted/opted-out peers vanish, US-07 AC2). */
export function getMatch(db: DB, userId: number, peerId: number): PeerCard | null {
  return findMatches(db, userId, 10_000).find((m) => m.id === peerId) ?? null;
}

function toCard(r: any): PeerCard {
  const shared = String(r.shared ?? "").split(",").filter(Boolean).sort();
  return {
    id: r.id,
    shared,
    sharedCount: Number(r.shared_count),
    name: r.show_name ? r.display_name : null,
    major: r.show_major ? r.major : null,
    studentType: r.show_type ? r.student_type : null,
    acceptsMessages: !!r.messaging_opt_in,
  };
}
