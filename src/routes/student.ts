import { Router } from "express";
import type { Deps } from "../app.js";
import { requireVerified } from "../services/auth.js";
import { COOKIE } from "../services/auth.js";
import { MSG } from "../domain/messages.js";
import { validateInterests, parseProfileFields, saveProfile, getInterests, deleteUser } from "../domain/profile.js";
import { findMatches, getMatch } from "../domain/matching.js";
import { listByCategory, getResource, recommendFor } from "../domain/resources.js";
import { rateMatch } from "../domain/ratings.js";
import { track } from "../domain/metrics.js";
import { CATEGORIES } from "../interests.js";
import { canMessage, sendMessage, thread, inbox, peerLabel, block, report } from "../domain/messaging.js";

export function studentRoutes({ db, config, clock }: Deps) {
  const r = Router();
  r.use(["/dashboard", "/profile", "/peers", "/resources", "/recommended", "/messages"], requireVerified);

  const profileRow = (id: number) => db.prepare("SELECT * FROM users WHERE id=?").get(id) as any;

  r.get("/dashboard", (req, res) => {
    const u = req.user!;
    res.render("dashboard", { title: "Dashboard", hasProfile: !!u.has_profile, interests: getInterests(db, u.id) });
  });

  // ---- US-01 / UC-2 Create interest profile -----------------------------------------
  r.get("/profile", (req, res) => {
    const u = profileRow(req.user!.id);
    res.render("profile", { title: "Your profile", profile: u, selected: getInterests(db, u.id), error: null, onboarding: req.query.onboarding === "1" });
  });

  r.post("/profile", (req, res) => {
    const userId = req.user!.id;
    const v = validateInterests(req.body.interests, config.minInterests, config.maxInterests);
    if (!v.ok) {
      // US-01 AC4: show the message and change nothing.
      const raw = req.body.interests;
      const attempted = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
      return res.status(400).render("profile", { title: "Your profile", profile: { ...profileRow(userId), ...parseProfileFields(req.body) }, selected: attempted, error: v.error, onboarding: req.body.onboarding === "1" });
    }
    saveProfile(db, userId, v.interests, parseProfileFields(req.body));
    track(db, clock, "profile_saved");
    res.redirect(303, `/dashboard?flash=${encodeURIComponent(MSG.profileSaved)}`);
  });

  /** US-01 AC3: Skip creates the account without a matching profile. */
  r.post("/profile/skip", (req, res) => {
    track(db, clock, "profile_skipped");
    res.redirect(303, "/dashboard?skipped=1");
  });

  /** US-07 / UC-6 Delete profile. */
  r.get("/profile/delete", (_req, res) => res.render("delete", { title: "Delete profile" }));
  r.post("/profile/delete", (req, res) => {
    if (req.body.confirm !== "DELETE") {
      return res.status(400).render("delete", { title: "Delete profile", error: "Type DELETE to confirm." });
    }
    deleteUser(db, req.user!.id);
    track(db, clock, "profile_deleted");
    res.clearCookie(COOKIE);
    res.redirect(303, "/?flash=" + encodeURIComponent("Your profile was deleted."));
  });

  // ---- US-02 / UC-1 Discover peers -----------------------------------------------------
  r.get("/peers", (req, res) => {
    const u = req.user!;
    if (!u.has_profile) {
      return res.render("peers", { title: "Discover Peers", matches: [], needsProfile: true, myInterests: [], myMessaging: false });
    }
    const matches = findMatches(db, u.id);
    track(db, clock, "matches_viewed");
    const myMessaging = !!(db.prepare("SELECT messaging_opt_in FROM users WHERE id=?").get(u.id) as any).messaging_opt_in;
    res.render("peers", { title: "Discover Peers", matches, needsProfile: false, myInterests: getInterests(db, u.id), myMessaging });
  });

  r.get("/peers/:id", (req, res) => {
    const match = getMatch(db, req.user!.id, Number(req.params.id));
    if (!match) return res.status(404).render("error", { title: "Match not available", message: "This student is no longer available for matching." });
    track(db, clock, "match_opened");
    res.render("peer", { title: "Match", match, rated: req.query.rated === "1", can: canMessage(db, req.user!.id, match.id) });
  });

  /** US-06 / UC-5 Rate match. Closing without rating stores nothing (AC2). */
  r.post("/peers/:id/rate", (req, res) => {
    const peerId = Number(req.params.id);
    const match = getMatch(db, req.user!.id, peerId);
    if (!match) return res.status(404).render("error", { title: "Match not available", message: "This student is no longer available for matching." });
    const v = req.body.relevant;
    if (v !== "yes" && v !== "no") return res.status(400).render("peer", { title: "Match", match, rated: false, can: canMessage(db, req.user!.id, match.id) });
    rateMatch(db, clock, config.ratingSecret, req.user!.id, peerId, v === "yes", match.sharedCount);
    res.redirect(303, `/peers/${peerId}?rated=1`);
  });

  // ---- US-03 / UC-4 Browse campus resources --------------------------------------------
  r.get("/resources", (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category : "";
    const valid = (CATEGORIES as readonly string[]).includes(category);
    const items = valid ? listByCategory(db, category) : [];
    track(db, clock, "resources_viewed");
    res.render("resources", { title: "Campus Resources", category: valid ? category : null, items });
  });

  r.get("/resources/:id", (req, res) => {
    const item = getResource(db, Number(req.params.id));
    if (!item) return res.status(404).render("error", { title: MSG.noResources, message: "This listing is no longer available." });
    res.render("resource", { title: item.name, item });
  });

  // ---- US-05 Recommended for You --------------------------------------------------------
  r.get("/recommended", (req, res) => {
    const items = recommendFor(db, req.user!.id);
    track(db, clock, "recommendations_viewed");
    res.render("recommended", { title: "Recommended for You", items });
  });

  // ---- F-9 / US-10 Direct messages between matched, opted-in students -----------------
  r.get("/messages", (req, res) => {
    const me = req.user!.id;
    const convos = inbox(db, me).map((c) => ({ ...c, name: peerLabel(db, c.peerId) }));
    const optedIn = !!(db.prepare("SELECT messaging_opt_in FROM users WHERE id=?").get(me) as any).messaging_opt_in;
    res.render("messages", { title: "Messages", convos, optedIn });
  });

  function renderThread(req: import("express").Request, res: import("express").Response, status = 200, error: string | null = null, draft = "") {
    const me = req.user!.id, peer = Number(req.params.peerId);
    const msgs = thread(db, clock, me, peer);
    const can = canMessage(db, me, peer);
    if (!msgs.length && !can.match) return res.status(404).render("error", { title: "Conversation not available", message: "You can only message students you are matched with." });
    res.status(status).render("thread", { title: "Messages", peerId: peer, name: peerLabel(db, peer), msgs, can, error, draft, me, reported: req.query.reported === "1" });
  }

  r.get("/messages/:peerId", (req, res) => renderThread(req, res));

  r.post("/messages/:peerId", (req, res) => {
    const peer = Number(req.params.peerId);
    const result = sendMessage(db, clock, req.user!.id, peer, req.body.body);
    if (!result.ok) return renderThread(req, res, 400, result.error, String(req.body.body ?? "").slice(0, 1000));
    track(db, clock, "message_sent");
    res.redirect(303, `/messages/${peer}`);
  });

  r.post("/messages/:peerId/block", (req, res) => {
    block(db, clock, req.user!.id, Number(req.params.peerId));
    res.redirect(303, "/messages?flash=" + encodeURIComponent("Blocked. You won't see or hear from this student again."));
  });

  r.post("/messages/:peerId/report/:messageId", (req, res) => {
    report(db, clock, req.user!.id, Number(req.params.messageId), String(req.body.reason ?? "").trim());
    res.redirect(303, `/messages/${req.params.peerId}?reported=1`);
  });

  return r;
}
