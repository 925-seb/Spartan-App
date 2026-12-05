import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import type { DB } from "../db.js";
import type { Clock } from "../clock.js";
import { HOUR } from "../clock.js";

export interface SessionUser {
  id: number; email: string; role: "student" | "leader" | "admin"; verified: number; has_profile: number;
  display_name: string | null; matching_opt_in: number;
}

declare global {
  namespace Express {
    interface Request { user?: SessionUser; csrf?: string; sessionId?: string }
  }
}

export const COOKIE = "spartan_sid";

export function createSession(db: DB, clock: Clock, userId: number, ttlHours: number) {
  const id = randomBytes(32).toString("base64url");
  const csrf = randomBytes(24).toString("base64url");
  const expires = new Date(clock.now().getTime() + ttlHours * HOUR).toISOString();
  db.prepare("INSERT INTO sessions (id, user_id, csrf, expires_at) VALUES (?,?,?,?)").run(id, userId, csrf, expires);
  return { id, expires };
}

export function loadSession(db: DB, clock: Clock) {
  const q = db.prepare(`SELECT s.id AS sid, s.csrf, s.expires_at, u.id, u.email, u.role, u.verified, u.has_profile, u.display_name, u.matching_opt_in
                        FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`);
  return (req: Request, _res: Response, next: NextFunction) => {
    const sid = req.cookies?.[COOKIE];
    if (sid) {
      const row = q.get(sid) as any;
      if (row && new Date(row.expires_at) > clock.now()) {
        req.sessionId = row.sid;
        req.csrf = row.csrf;
        req.user = { id: row.id, email: row.email, role: row.role, verified: row.verified, has_profile: row.has_profile, display_name: row.display_name, matching_opt_in: row.matching_opt_in };
      }
    }
    next();
  };
}

/** NFR01(a) / US-04 AC5: unverified or anonymous visitors are redirected and see no student data. */
export function requireVerified(req: Request, res: Response, next: NextFunction) {
  if (!req.user || !req.user.verified) return res.redirect(303, "/register");
  next();
}

export function requireRole(...roles: SessionUser["role"][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !req.user.verified) return res.redirect(303, "/register");
    if (!roles.includes(req.user.role)) return res.status(403).render("error", { title: "Not allowed", message: "Your account does not have access to this page." });
    next();
  };
}

/** Synchronizer-token CSRF check for every state-changing request made with a session. */
export function csrfCheck(req: Request, res: Response, next: NextFunction) {
  if (req.method === "GET" || req.method === "HEAD") return next();
  if (!req.sessionId) return next(); // anonymous forms (register) carry no session to forge
  if (req.body?._csrf !== req.csrf) return res.status(403).render("error", { title: "Session expired", message: "Please reload the page and try again." });
  next();
}
