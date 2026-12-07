import type { DB } from "../db.js";
import { tx } from "../db.js";
import { INTEREST_IDS } from "../interests.js";
import { MSG } from "./messages.js";

export type ValidationResult = { ok: true; interests: string[] } | { ok: false; error: string };

/** F-1 boundary rule (Section 2): a matching profile holds 1 to 10 known interests. */
export function validateInterests(raw: unknown, min = 1, max = 10): ValidationResult {
  const arr = (Array.isArray(raw) ? raw : raw == null || raw === "" ? [] : [raw]).map(String);
  const unique = [...new Set(arr)].filter((id) => INTEREST_IDS.has(id));
  if (unique.length < min) return { ok: false, error: MSG.minInterests };
  if (unique.length > max) return { ok: false, error: MSG.maxInterests };
  return { ok: true, interests: unique };
}

export interface ProfileFields {
  display_name?: string | null;
  major?: string | null;
  student_type?: "freshman" | "transfer" | null;
  show_name?: boolean;
  show_major?: boolean;
  show_type?: boolean;
  matching_opt_in?: boolean;
  messaging_opt_in?: boolean;
}

const clean = (v: unknown, max = 60) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s.length ? s : null;
};

export function parseProfileFields(body: Record<string, unknown>): ProfileFields {
  const t = body.student_type;
  return {
    display_name: clean(body.display_name),
    major: clean(body.major, 80),
    student_type: t === "freshman" || t === "transfer" ? t : null,
    show_name: body.show_name === "on" || body.show_name === "1",
    show_major: body.show_major === "on" || body.show_major === "1",
    show_type: body.show_type === "on" || body.show_type === "1",
    matching_opt_in: body.matching_opt_in === "on" || body.matching_opt_in === "1",
    messaging_opt_in: body.messaging_opt_in === "on" || body.messaging_opt_in === "1",
  };
}

/** US-01 AC1: store a validated matching profile. Nothing changes if validation fails (AC4). */
export function saveProfile(db: DB, userId: number, interests: string[], fields: ProfileFields) {
  tx(db, () => {
    db.prepare(
      `UPDATE users SET display_name=?, major=?, student_type=?, show_name=?, show_major=?, show_type=?,
         matching_opt_in=?, messaging_opt_in=?, has_profile=1 WHERE id=?`
    ).run(
      fields.display_name ?? null, fields.major ?? null, fields.student_type ?? null,
      fields.show_name ? 1 : 0, fields.show_major ? 1 : 0, fields.show_type ? 1 : 0,
      fields.matching_opt_in === false ? 0 : 1, fields.messaging_opt_in ? 1 : 0, userId
    );
    db.prepare("DELETE FROM user_interests WHERE user_id=?").run(userId);
    const ins = db.prepare("INSERT INTO user_interests (user_id, interest_id) VALUES (?, ?)");
    for (const i of interests) ins.run(userId, i);
  });
}

export function getInterests(db: DB, userId: number): string[] {
  return (db.prepare("SELECT interest_id FROM user_interests WHERE user_id=? ORDER BY interest_id").all(userId) as { interest_id: string }[])
    .map((r) => r.interest_id);
}

/** F-6 / US-07: delete the profile and everything linked to it, immediately. */
export function deleteUser(db: DB, userId: number) {
  // Cascades remove interests, tokens and sessions. Ratings never held the user's identity.
  db.prepare("DELETE FROM users WHERE id=?").run(userId);
}
