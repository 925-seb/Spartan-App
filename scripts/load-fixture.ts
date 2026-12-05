/** Creates N verified students with random interests and prints session ids for the k6 TC-16 test. */
import { openDb } from "../src/db.js";
import { loadConfig } from "../src/config.js";
import { systemClock } from "../src/clock.js";
import { saveProfile } from "../src/domain/profile.js";
import { createSession } from "../src/services/auth.js";
import { INTERESTS } from "../src/interests.js";

const n = Number(process.argv[2] ?? 2000);
const config = loadConfig();
const db = openDb(config.databasePath);
const sids: string[] = [];
const now = systemClock.now().toISOString();
db.exec("BEGIN");
for (let i = 0; i < n; i++) {
  const email = `load${i}@sjsu.edu`;
  db.prepare("INSERT OR IGNORE INTO users (email, verified, created_at) VALUES (?, 1, ?)").run(email, now);
  const { id } = db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: number };
  const picks = [...INTERESTS].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 10)).map((x) => x.id);
  saveProfile(db, id, picks, { show_name: true, matching_opt_in: true, display_name: `Load ${i}` });
  if (i < 200) sids.push(createSession(db, systemClock, id, 24).id);
}
db.exec("COMMIT");
console.log(sids.join(","));
