import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { systemClock } from "./clock.js";
import { MemoryMailer, SmtpMailer } from "./services/mailer.js";
import { startPurgeJob } from "./services/purge.js";
import { setupDemo } from "./domain/demo.js";

const config = loadConfig();
if (process.env.NODE_ENV === "production" && config.ratingSecret === "dev-only-change-me") {
  throw new Error("Set RATING_SECRET in production.");
}
const db = openDb(config.databasePath);
const mailer = config.smtpUrl ? new SmtpMailer(config.smtpUrl, config.mailFrom) : new MemoryMailer(true);
if (!config.smtpUrl) console.log("SMTP_URL not set: verification links are printed to this console.");

if (config.demo.enabled) {
  setupDemo(db, systemClock, config);
  console.log(`Demo sign-in enabled for ${config.demo.email}`);
}
const app = createApp({ db, config, clock: systemClock, mailer });
startPurgeJob(db, systemClock);
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`Spartan App listening on ${config.baseUrl} (port ${port})`));
