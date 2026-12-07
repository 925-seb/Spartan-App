import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import { HOUR } from "../clock.js";
import { getMatch, type PeerCard } from "./matching.js";

/**
 * F-9 Direct messaging (scope change after Deliverable 2, see docs/scope-change-messaging.md).
 * A student may message a peer only while:
 *   - both are verified and currently matched (share >= 1 interest, both in matching), and
 *   - both have opted in to messages, and
 *   - neither has blocked the other.
 * Turning messages off, blocking, or the peer leaving matching makes the thread read-only.
 */
export const MAX_BODY = 1000;
export const MAX_PER_HOUR = 30;

export const MSG_TEXT = {
  meOff: "Turn on messages in your profile to message your matches.",
  peerOff: "This student hasn't turned on messages.",
  notMatched: "You can only message students you are matched with.",
  blocked: "You can't message this student.",
  empty: "Write a message first.",
  tooLong: `Messages can be up to ${MAX_BODY} characters.`,
  rate: "You're sending messages too fast. Try again later.",
  suspended: "Your messaging is paused after a report. Contact the Spartan App team.",
} as const;

export type CanMessage = { ok: true; match: PeerCard } | { ok: false; reason: string; match: PeerCard | null };

export function isBlocked(db: DB, a: number, b: number): boolean {
  return !!db.prepare("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").get(a, b, b, a);
}

export function canMessage(db: DB, me: number, peer: number): CanMessage {
  if (isBlocked(db, me, peer)) return { ok: false, reason: MSG_TEXT.blocked, match: null };
  const match = getMatch(db, me, peer);
  if (!match) return { ok: false, reason: MSG_TEXT.notMatched, match: null };
  const mine = db.prepare("SELECT messaging_opt_in, messaging_suspended FROM users WHERE id=?").get(me) as { messaging_opt_in: number; messaging_suspended: number } | undefined;
  if (mine?.messaging_suspended) return { ok: false, reason: MSG_TEXT.suspended, match };
  if (!mine?.messaging_opt_in) return { ok: false, reason: MSG_TEXT.meOff, match };
  if (!match.acceptsMessages) return { ok: false, reason: MSG_TEXT.peerOff, match };
  return { ok: true, match };
}

export type SendResult = { ok: true; id: number } | { ok: false; error: string };

export function sendMessage(db: DB, clock: Clock, from: number, to: number, raw: unknown): SendResult {
  const body = typeof raw === "string" ? raw.trim() : "";
  if (!body) return { ok: false, error: MSG_TEXT.empty };
  if (body.length > MAX_BODY) return { ok: false, error: MSG_TEXT.tooLong };
  const can = canMessage(db, from, to);
  if (!can.ok) return { ok: false, error: can.reason };
  const since = new Date(clock.now().getTime() - HOUR).toISOString();
  const sent = (db.prepare("SELECT COUNT(*) AS n FROM messages WHERE sender_id=? AND created_at >= ?").get(from, since) as { n: number }).n;
  if (sent >= MAX_PER_HOUR) return { ok: false, error: MSG_TEXT.rate };
  const id = Number(db.prepare("INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)")
    .run(from, to, body, clock.now().toISOString()).lastInsertRowid);
  return { ok: true, id };
}

export interface Message { id: number; sender_id: number; recipient_id: number; body: string; created_at: string; read_at: string | null }

/** Thread between two students; marks messages to `me` as read. Hidden entirely once either blocks the other. */
export function thread(db: DB, clock: Clock, me: number, peer: number): Message[] {
  if (isBlocked(db, me, peer)) return [];
  db.prepare("UPDATE messages SET read_at=? WHERE recipient_id=? AND sender_id=? AND read_at IS NULL").run(clock.now().toISOString(), me, peer);
  return db.prepare(`SELECT * FROM messages WHERE (sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?)
                     ORDER BY created_at, id`).all(me, peer, peer, me) as unknown as Message[];
}

export interface Conversation { peerId: number; last: string; lastAt: string; unread: number }

export function inbox(db: DB, me: number): Conversation[] {
  const rows = db.prepare(`
    SELECT CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS peer,
           MAX(created_at) AS last_at,
           SUM(CASE WHEN recipient_id = ? AND read_at IS NULL THEN 1 ELSE 0 END) AS unread
    FROM messages WHERE sender_id = ? OR recipient_id = ?
    GROUP BY peer ORDER BY last_at DESC`).all(me, me, me, me) as { peer: number; last_at: string; unread: number }[];
  const lastQ = db.prepare(`SELECT body FROM messages WHERE ((sender_id=? AND recipient_id=?) OR (sender_id=? AND recipient_id=?))
                            ORDER BY created_at DESC, id DESC LIMIT 1`);
  return rows.filter((r) => !isBlocked(db, me, r.peer)).map((r) => ({
    peerId: r.peer, lastAt: r.last_at, unread: Number(r.unread),
    last: (lastQ.get(me, r.peer, r.peer, me) as { body: string }).body,
  }));
}

export function unreadCount(db: DB, me: number): number {
  return (db.prepare(`SELECT COUNT(*) AS n FROM messages m WHERE recipient_id=? AND read_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=m.recipient_id AND b.blocked_id=m.sender_id)
                                           OR (b.blocker_id=m.sender_id AND b.blocked_id=m.recipient_id))`).get(me) as { n: number }).n;
}

/** Name a peer the way matches show them: only the fields they allow. Falls back for ex-matches. */
export function peerLabel(db: DB, peer: number): string {
  const u = db.prepare("SELECT display_name, show_name FROM users WHERE id=?").get(peer) as { display_name: string | null; show_name: number } | undefined;
  if (!u) return "Former student";
  return u.show_name && u.display_name ? u.display_name : "SJSU student";
}

export function block(db: DB, clock: Clock, me: number, peer: number) {
  db.prepare("INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?,?,?)").run(me, peer, clock.now().toISOString());
}

/** Report a message the student received. Keeps the text, reason and sender, not who reported. */
export function report(db: DB, clock: Clock, me: number, messageId: number, reason: string): boolean {
  const m = db.prepare("SELECT id, body, sender_id FROM messages WHERE id=? AND recipient_id=?").get(messageId, me) as { id: number; body: string; sender_id: number } | undefined;
  if (!m) return false;
  db.prepare("INSERT INTO message_reports (message_id, sender_id, body, reason, created_at) VALUES (?,?,?,?,?)")
    .run(m.id, m.sender_id, m.body, (reason || "No reason given").slice(0, 200), clock.now().toISOString());
  return true;
}

export function openReports(db: DB) {
  return db.prepare(`SELECT r.*, u.messaging_suspended FROM message_reports r LEFT JOIN users u ON u.id = r.sender_id
                     WHERE r.resolved = 0 ORDER BY r.created_at`).all() as unknown as
    { id: number; sender_id: number | null; body: string; reason: string; created_at: string; messaging_suspended: number | null }[];
}

export function resolveReport(db: DB, reportId: number, suspendSender: boolean) {
  const r = db.prepare("SELECT sender_id FROM message_reports WHERE id=?").get(reportId) as { sender_id: number | null } | undefined;
  if (!r) return;
  if (suspendSender && r.sender_id) db.prepare("UPDATE users SET messaging_suspended=1 WHERE id=?").run(r.sender_id);
  db.prepare("UPDATE message_reports SET resolved=1 WHERE id=?").run(reportId);
}
