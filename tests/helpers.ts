import request from "supertest";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { openDb } from "../src/db.js";
import { FakeClock } from "../src/clock.js";
import { MemoryMailer } from "../src/services/mailer.js";
import { saveProfile } from "../src/domain/profile.js";

export function setup(overrides: Parameters<typeof loadConfig>[0] = {}) {
  const config = loadConfig({ databasePath: ":memory:", baseUrl: "http://test.local", adminEmails: ["admin@sjsu.edu"], leaderEmails: ["leader@sjsu.edu"], ...overrides });
  const db = openDb(":memory:");
  const clock = new FakeClock();
  const mailer = new MemoryMailer();
  const app = createApp({ db, config, clock, mailer });

  /** Extract the token from the last verification email. */
  const lastToken = () => {
    const m = /token=([^\s"]+)/.exec(mailer.last().text);
    return decodeURIComponent(m![1]);
  };

  /** Register + verify via HTTP, return an agent holding the session cookie and its CSRF token. */
  async function login(email: string) {
    const agent = request.agent(app);
    await agent.post("/register").type("form").send({ email }).expect(200);
    await agent.get(`/verify?token=${encodeURIComponent(lastToken())}`).expect(303);
    const page = await agent.get("/profile");
    const csrf = /name="_csrf" value="([^"]+)"/.exec(page.text)![1];
    const id = (db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: number }).id;
    return { agent, csrf, id };
  }

  /** Insert a verified student with a profile directly (fast fixture). */
  function student(email: string, interests: string[], opts: { optIn?: boolean; name?: string } = {}) {
    db.prepare("INSERT INTO users (email, verified, created_at) VALUES (?, 1, ?)").run(email, clock.now().toISOString());
    const id = (db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: number }).id;
    saveProfile(db, id, interests, { display_name: opts.name ?? email.split("@")[0], show_name: true, matching_opt_in: opts.optIn ?? true });
    return id;
  }

  return { app, db, clock, mailer, config, login, student, lastToken };
}

export const ten = ["computer-science","engineering","business","biology","nursing-health","psychology","art-design","journalism-media","kinesiology","gaming"];
export const eleven = [...ten, "music"];
