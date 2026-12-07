import { createHash, randomBytes } from "node:crypto";
import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import { HOUR } from "../clock.js";

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export function isAllowedEmail(email: string, domain: string): boolean {
  const e = email.trim().toLowerCase();
  // exactly one @, non-empty local part, exact domain match (rejects sub.sjsu.edu.evil.com etc.)
  const m = /^[^\s@]+@([^\s@]+)$/.exec(e);
  return !!m && m[1] === domain;
}

/** F-4: issue a single-use token. Only its hash is stored. */
export function issueToken(db: DB, userId: number, clock: Clock): string {
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO verification_tokens (token_hash, user_id, created_at) VALUES (?, ?, ?)")
    .run(hashToken(token), userId, clock.now().toISOString());
  return token;
}

export type VerifyResult =
  | { status: "ok"; userId: number }
  | { status: "expired"; userId: number }
  | { status: "invalid" };

/** UC-3 main flow and alternates 3a (invalid/forged/used) and 3b (expired, 24 h or older). */
export function consumeToken(db: DB, token: string, clock: Clock, ttlHours = 24): VerifyResult {
  if (typeof token !== "string" || token.length < 10 || token.length > 200) return { status: "invalid" };
  const row = db.prepare("SELECT user_id, created_at, used_at FROM verification_tokens WHERE token_hash=?")
    .get(hashToken(token)) as { user_id: number; created_at: string; used_at: string | null } | undefined;
  if (!row || row.used_at) return { status: "invalid" };
  const age = clock.now().getTime() - new Date(row.created_at).getTime();
  if (age >= ttlHours * HOUR) return { status: "expired", userId: row.user_id };
  const now = clock.now().toISOString();
  db.prepare("UPDATE verification_tokens SET used_at=? WHERE token_hash=?").run(now, hashToken(token));
  db.prepare("UPDATE users SET verified=1, verified_at=COALESCE(verified_at, ?) WHERE id=?").run(now, row.user_id);
  return { status: "ok", userId: row.user_id };
}
