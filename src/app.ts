import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DB } from "./db.js";
import type { AppConfig } from "./config.js";
import type { Clock } from "./clock.js";
import type { Mailer } from "./services/mailer.js";
import { loadSession, csrfCheck } from "./services/auth.js";
import { INTERESTS, CATEGORIES, interestLabel } from "./interests.js";
import { MSG } from "./domain/messages.js";
import { unreadCount } from "./domain/messaging.js";
import { authRoutes } from "./routes/auth.js";
import { studentRoutes } from "./routes/student.js";
import { adminRoutes } from "./routes/admin.js";
import { leaderRoutes } from "./routes/leader.js";

export interface Deps { db: DB; config: AppConfig; clock: Clock; mailer: Mailer }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function createApp(deps: Deps) {
  const app = express();
  app.set("view engine", "ejs");
  app.set("views", path.join(root, "views"));
  app.disable("x-powered-by");
  if (deps.config.secureCookies) app.set("trust proxy", 1); // behind the host's HTTPS proxy

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer"); // verification tokens never leak via Referer
    res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'");
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use("/static", express.static(path.join(root, "public"), { maxAge: "1h" }));
  app.use(express.urlencoded({ extended: true, limit: "20kb" }));
  app.use(cookieParser());
  app.use(loadSession(deps.db, deps.clock));
  app.use((req, res, next) => {
    res.locals.user = req.user ?? null;
    res.locals.csrf = req.csrf ?? "";
    res.locals.INTERESTS = INTERESTS;
    res.locals.CATEGORIES = CATEGORIES;
    res.locals.interestLabel = interestLabel;
    res.locals.MSG = MSG;
    res.locals.path = req.path;
    res.locals.flash = typeof req.query.flash === "string" ? req.query.flash : null;
    res.locals.ssoEnabled = deps.config.sso.enabled;
    res.locals.demoEnabled = deps.config.demo.enabled;
    res.locals.demo = { email: deps.config.demo.email, password: deps.config.demo.password };
    res.locals.unread = req.user?.verified ? unreadCount(deps.db, req.user.id) : 0;
    res.locals.isDemo = deps.config.demo.enabled && req.user?.email === deps.config.demo.email;
    // Without SMTP in production, verification emails cannot go out: say so on the register page.
    res.locals.emailUnavailable = !deps.config.smtpUrl && deps.config.secureCookies;
    next();
  });
  app.use(csrfCheck);

  app.get("/healthz", (_req, res) => { res.json({ ok: true }); });
  app.use(authRoutes(deps));
  app.use(studentRoutes(deps));
  app.use("/admin", adminRoutes(deps));
  app.use("/leader", leaderRoutes(deps));

  app.use((_req, res) => { res.status(404).render("error", { title: "Page not found", message: "That page does not exist." }); });
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).render("error", { title: "Something went wrong", message: "Please try again in a moment." });
  });
  return app;
}
