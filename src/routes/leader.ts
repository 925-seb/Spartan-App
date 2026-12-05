import { Router } from "express";
import type { Deps } from "../app.js";
import { requireRole } from "../services/auth.js";
import { createSession, sessionsForLeader } from "../domain/orientation.js";

/** US-09 / UC-8 Share orientation sign-up link (Orientation Student Leader). */
export function leaderRoutes({ db, config, clock }: Deps) {
  const r = Router();
  r.use(requireRole("leader", "admin"));

  r.get("/", (req, res) => {
    res.render("leader/index", { title: "Orientation links", sessions: sessionsForLeader(db, req.user!.id), baseUrl: config.baseUrl, error: null, now: clock.now().toISOString() });
  });

  r.post("/sessions", (req, res) => {
    const name = String(req.body.name ?? "").trim().slice(0, 80);
    if (!name) {
      return res.status(400).render("leader/index", { title: "Orientation links", sessions: sessionsForLeader(db, req.user!.id), baseUrl: config.baseUrl, error: "Give the session a name.", now: clock.now().toISOString() });
    }
    createSession(db, clock, req.user!.id, name, config.orientationWindowDays);
    res.redirect(303, "/leader");
  });

  return r;
}
