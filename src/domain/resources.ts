import type { DB } from "../db.js";
import { tx } from "../db.js";
import type { Clock } from "../clock.js";
import { CATEGORIES, INTEREST_IDS } from "../interests.js";

export interface Resource {
  id: number; name: string; category: string; location: string; description: string;
  url: string | null; archived: number; tags: string[];
}

const withTags = (db: DB, rows: any[]): Resource[] => {
  const q = db.prepare("SELECT interest_id FROM resource_tags WHERE resource_id=? ORDER BY interest_id");
  return rows.map((r) => ({ ...r, tags: (q.all(r.id) as any[]).map((t) => t.interest_id) }));
};

/** F-3 / US-03 AC1: active listings in one category. */
export function listByCategory(db: DB, category: string): Resource[] {
  return withTags(db, db.prepare("SELECT * FROM resources WHERE archived=0 AND category=? ORDER BY name").all(category) as any[]);
}

export function getResource(db: DB, id: number, includeArchived = false): Resource | null {
  const r = db.prepare(`SELECT * FROM resources WHERE id=? ${includeArchived ? "" : "AND archived=0"}`).get(id);
  return r ? withTags(db, [r])[0] : null;
}

export function listAll(db: DB, includeArchived = true): Resource[] {
  return withTags(db, db.prepare(`SELECT * FROM resources ${includeArchived ? "" : "WHERE archived=0"} ORDER BY archived, category, name`).all() as any[]);
}

/** F-3 / US-05: active listings whose tags overlap the student's interests, most overlap first. */
export function recommendFor(db: DB, userId: number): Resource[] {
  const rows = db.prepare(`
    SELECT r.*, COUNT(*) AS overlap FROM resources r
    JOIN resource_tags t ON t.resource_id = r.id
    JOIN user_interests ui ON ui.interest_id = t.interest_id AND ui.user_id = ?
    WHERE r.archived = 0
    GROUP BY r.id ORDER BY overlap DESC, r.name`).all(userId) as any[];
  return withTags(db, rows);
}

export interface ResourceInput { name: string; category: string; location: string; description: string; url: string; tags: string[] }
export type ResourceErrors = Partial<Record<keyof ResourceInput, string>>;

/** F-7 / US-08 AC2: name, category, location, description and >= 1 tag are required. */
export function validateResource(body: Record<string, unknown>): { input: ResourceInput; errors: ResourceErrors } {
  const s = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim() : "");
  const rawTags = body.tags;
  const tags = [...new Set((Array.isArray(rawTags) ? rawTags : rawTags ? [rawTags] : []).map(String))].filter((t) => INTEREST_IDS.has(t));
  const input = { name: s("name"), category: s("category"), location: s("location"), description: s("description"), url: s("url"), tags };
  const errors: ResourceErrors = {};
  if (!input.name) errors.name = "required";
  if (!(CATEGORIES as readonly string[]).includes(input.category)) errors.category = "required";
  if (!input.location) errors.location = "required";
  if (!input.description) errors.description = "required";
  if (!input.tags.length) errors.tags = "required";
  if (input.url && !/^https:\/\//i.test(input.url)) errors.url = "must start with https://";
  return { input, errors };
}

export function upsertResource(db: DB, clock: Clock, input: ResourceInput, id?: number): number {
  const now = clock.now().toISOString();
  return tx(db, () => {
    let rid = id;
    if (rid) {
      db.prepare("UPDATE resources SET name=?, category=?, location=?, description=?, url=?, updated_at=? WHERE id=?")
        .run(input.name, input.category, input.location, input.description, input.url || null, now, rid);
      db.prepare("DELETE FROM resource_tags WHERE resource_id=?").run(rid);
    } else {
      rid = Number(db.prepare("INSERT INTO resources (name, category, location, description, url, created_at, updated_at) VALUES (?,?,?,?,?,?,?)")
        .run(input.name, input.category, input.location, input.description, input.url || null, now, now).lastInsertRowid);
    }
    const ins = db.prepare("INSERT INTO resource_tags (resource_id, interest_id) VALUES (?, ?)");
    for (const t of input.tags) ins.run(rid, t);
    return rid!;
  });
}

export function setArchived(db: DB, id: number, archived: boolean) {
  db.prepare("UPDATE resources SET archived=? WHERE id=?").run(archived ? 1 : 0, id);
}
