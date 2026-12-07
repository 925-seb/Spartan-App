import { Router } from "express";
import type { Deps } from "../app.js";
import { requireRole } from "../services/auth.js";
import { listAll, getResource, validateResource, upsertResource, setArchived } from "../domain/resources.js";
import { pilotReport } from "../domain/metrics.js";
import { openReports, resolveReport } from "../domain/messaging.js";

/** US-08 / UC-7 Manage resource directory (Directory Administrator). */
export function adminRoutes({ db, clock }: Deps) {
  const r = Router();
  r.use(requireRole("admin"));

  r.get("/", (_req, res) => res.redirect(303, "/admin/resources"));

  r.get("/resources", (_req, res) => res.render("admin/resources", { title: "Directory", items: listAll(db) }));

  r.get("/resources/new", (_req, res) =>
    res.render("admin/resource-form", { title: "New listing", item: { tags: [] }, errors: {}, action: "/admin/resources" }));

  r.post("/resources", (req, res) => {
    const { input, errors } = validateResource(req.body);
    if (Object.keys(errors).length) {
      return res.status(400).render("admin/resource-form", { title: "New listing", item: input, errors, action: "/admin/resources" });
    }
    upsertResource(db, clock, input);
    res.redirect(303, "/admin/resources?flash=" + encodeURIComponent("Listing saved."));
  });

  r.get("/resources/:id/edit", (req, res) => {
    const item = getResource(db, Number(req.params.id), true);
    if (!item) return res.status(404).render("error", { title: "Not found", message: "Listing not found." });
    res.render("admin/resource-form", { title: "Edit listing", item, errors: {}, action: `/admin/resources/${item.id}` });
  });

  r.post("/resources/:id", (req, res) => {
    const id = Number(req.params.id);
    if (!getResource(db, id, true)) return res.status(404).render("error", { title: "Not found", message: "Listing not found." });
    const { input, errors } = validateResource(req.body);
    if (Object.keys(errors).length) {
      return res.status(400).render("admin/resource-form", { title: "Edit listing", item: { ...input, id }, errors, action: `/admin/resources/${id}` });
    }
    upsertResource(db, clock, input, id);
    res.redirect(303, "/admin/resources?flash=" + encodeURIComponent("Listing updated."));
  });

  r.post("/resources/:id/archive", (req, res) => {
    setArchived(db, Number(req.params.id), req.body.archived !== "0");
    res.redirect(303, "/admin/resources");
  });

  /** Pilot measurement dashboard for KR1 (activity) and KR2 (relevance, PM-1). */
  r.get("/pilot", (_req, res) => res.render("admin/pilot", { title: "Pilot metrics", report: pilotReport(db) }));

  /** F-9 safety: review reported messages; optionally pause the sender's messaging. */
  r.get("/reports", (_req, res) => res.render("admin/reports", { title: "Message reports", reports: openReports(db) }));
  r.post("/reports/:id", (req, res) => {
    resolveReport(db, Number(req.params.id), req.body.suspend === "1");
    res.redirect(303, "/admin/reports");
  });

  return r;
}
