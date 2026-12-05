import { Router } from "express";
import type { Deps } from "../app.js";
import { MSG } from "../domain/messages.js";
import { isAllowedEmail, issueToken, consumeToken } from "../domain/tokens.js";
import { lookupSession } from "../domain/orientation.js";
import { track } from "../domain/metrics.js";
import { verificationEmail } from "../services/mailer.js";
import { createSession, COOKIE } from "../services/auth.js";

export function authRoutes({ db, config, clock, mailer }: Deps) {
  const r = Router();

  const roleFor = (email: string) =>
    config.adminEmails.includes(email) ? "admin" : config.leaderEmails.includes(email) ? "leader" : "student";

  async function sendLink(userId: number, email: string) {
    const token = issueToken(db, userId, clock);
    const link = `${config.baseUrl}/verify?token=${encodeURIComponent(token)}`;
    await mailer.send({ to: email, ...verificationEmail(link) });
  }

  r.get("/", (req, res) => {
    if (req.user?.verified) return res.redirect(303, "/dashboard");
    res.render("landing", { title: "Spartan App" });
  });

  r.get("/register", (req, res) => {
    if (req.user?.verified) return res.redirect(303, "/dashboard");
    res.render("register", { title: "Join Spartan App", error: null, email: "", session: null, sent: false });
  });

  /** US-09: orientation session sign-up link. */
  r.get("/join/:code", (req, res) => {
    const found = lookupSession(db, clock, req.params.code);
    if (found.status !== "open") {
      return res.status(410).render("session-closed", { title: MSG.sessionLinkClosed });
    }
    res.render("register", { title: "Join Spartan App", error: null, email: "", session: found.session, sent: false });
  });

  /** US-04 AC1 / UC-3 precondition. */
  r.post("/register", async (req, res, next) => {
    try {
      const email = String(req.body.email ?? "").trim().toLowerCase();
      const code = typeof req.body.session === "string" ? req.body.session : "";
      let session = null;
      if (code) {
        const found = lookupSession(db, clock, code);
        if (found.status !== "open") return res.status(410).render("session-closed", { title: MSG.sessionLinkClosed });
        session = found.session;
      }
      if (!isAllowedEmail(email, config.allowedEmailDomain)) {
        return res.status(400).render("register", { title: "Join Spartan App", error: MSG.emailDomain, email, session, sent: false });
      }
      let user = db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: number } | undefined;
      if (!user) {
        const id = Number(db.prepare("INSERT INTO users (email, role, orientation_session_id, created_at) VALUES (?,?,?,?)")
          .run(email, roleFor(email), session?.id ?? null, clock.now().toISOString()).lastInsertRowid);
        user = { id };
        track(db, clock, "registered");
      }
      await sendLink(user.id, email);
      // Same response whether or not the account existed, so the page cannot be used to probe emails.
      res.render("register", { title: "Check your inbox", error: null, email, session, sent: true });
    } catch (e) { next(e); }
  });

  /** UC-3 Verify SJSU email. */
  r.get("/verify", (req, res) => {
    const token = typeof req.query.token === "string" ? req.query.token : "";
    const result = consumeToken(db, token, clock, config.tokenTtlHours);
    if (result.status === "invalid") {
      return res.status(400).render("verify-failed", { title: "Verification failed", message: MSG.tokenInvalid, resend: false });
    }
    if (result.status === "expired") {
      const u = db.prepare("SELECT email FROM users WHERE id=?").get(result.userId) as { email: string } | undefined;
      return res.status(400).render("verify-failed", { title: "Link expired", message: MSG.tokenExpired, resend: true, email: u?.email ?? "" });
    }
    // Promote role on each verification in case ADMIN_EMAILS / LEADER_EMAILS changed.
    const u = db.prepare("SELECT email FROM users WHERE id=?").get(result.userId) as { email: string };
    db.prepare("UPDATE users SET role=? WHERE id=?").run(roleFor(u.email), result.userId);
    track(db, clock, "verified");
    const s = createSession(db, clock, result.userId, config.sessionTtlHours);
    res.cookie(COOKIE, s.id, { httpOnly: true, sameSite: "lax", secure: config.secureCookies, maxAge: config.sessionTtlHours * 3600 * 1000 });
    const hp = db.prepare("SELECT has_profile FROM users WHERE id=?").get(result.userId) as { has_profile: number };
    // New students go straight to onboarding (NFR02: first matches in 5 minutes or less).
    res.redirect(303, hp.has_profile ? "/dashboard" : "/profile?onboarding=1");
  });

  /** "Click here to resend." */
  r.post("/verify/resend", async (req, res, next) => {
    try {
      const email = String(req.body.email ?? "").trim().toLowerCase();
      const u = isAllowedEmail(email, config.allowedEmailDomain)
        ? (db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: number } | undefined) : undefined;
      if (u) await sendLink(u.id, email);
      res.render("register", { title: "Check your inbox", error: null, email, session: null, sent: true });
    } catch (e) { next(e); }
  });

  /** Campus SSO (supporting actor). Off until SJSU IT grants OIDC access; see docs/sso.md. */
  r.get("/auth/sso", (_req, res) => {
    if (!config.sso.enabled) return res.redirect(303, "/register");
    res.status(501).render("error", { title: "Campus SSO", message: "Campus SSO is configured but the OIDC handshake is not implemented yet. Use your SJSU email link." });
  });

  r.post("/logout", (req, res) => {
    if (req.sessionId) db.prepare("DELETE FROM sessions WHERE id=?").run(req.sessionId);
    res.clearCookie(COOKIE);
    res.redirect(303, "/");
  });

  return r;
}
