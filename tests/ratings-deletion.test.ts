import { describe, it, expect } from "vitest";
import { setup } from "./helpers.js";
import { findMatches } from "../src/domain/matching.js";
import { relevanceReport } from "../src/domain/ratings.js";

// US-06 Rate a match · F-5 · NFR04
describe("US-06 match rating (TC-22, TC-23)", () => {
  it("TC-22: rating a match Relevant is stored without the rater's identity and counted", async () => {
    const t = setup();
    const peer = t.student("peer@sjsu.edu", ["gaming"]);
    const { agent, csrf } = await t.login("rater@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    await agent.post(`/peers/${peer}/rate`).type("form").send({ _csrf: csrf, relevant: "yes" }).expect(303);
    const rows = t.db.prepare("SELECT * FROM match_ratings").all() as any[];
    expect(rows).toHaveLength(1);
    expect(rows[0].relevant).toBe(1);
    const dump = JSON.stringify(rows);
    expect(dump).not.toContain("rater");
    expect(Object.keys(rows[0]).sort()).toEqual(["created_at", "id", "pair_hash", "relevant", "shared_interest_count"]);
    expect(relevanceReport(t.db)).toMatchObject({ total: 1, relevant: 1, rate: 1 });
  });

  it("re-rating the same match replaces the earlier answer instead of double counting", async () => {
    const t = setup();
    const peer = t.student("peer@sjsu.edu", ["gaming"]);
    const { agent, csrf } = await t.login("rater@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    await agent.post(`/peers/${peer}/rate`).type("form").send({ _csrf: csrf, relevant: "yes" });
    await agent.post(`/peers/${peer}/rate`).type("form").send({ _csrf: csrf, relevant: "no" });
    expect(relevanceReport(t.db)).toMatchObject({ total: 1, relevant: 0 });
  });

  it("TC-23: closing a match without rating stores nothing and the match remains", async () => {
    const t = setup();
    const peer = t.student("peer@sjsu.edu", ["gaming"]);
    const { agent, csrf, id } = await t.login("rater@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    await agent.get(`/peers/${peer}`).expect(200);
    await agent.get("/peers").expect(200);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM match_ratings").get()).toMatchObject({ n: 0 });
    expect(findMatches(t.db, id).map((m) => m.id)).toContain(peer);
  });

  it("PM-1 report logic: target met only at >= 85% from >= 100 ratings", () => {
    const t = setup();
    const ins = t.db.prepare("INSERT INTO match_ratings (pair_hash, relevant, shared_interest_count, created_at) VALUES (?,?,1,'2026-09-01')");
    for (let i = 0; i < 100; i++) ins.run(`h${i}`, i < 85 ? 1 : 0);
    expect(relevanceReport(t.db)).toMatchObject({ total: 100, rate: 0.85, meetsTarget: true });
    const t2 = setup();
    for (let i = 0; i < 99; i++) t2.db.prepare("INSERT INTO match_ratings (pair_hash, relevant, shared_interest_count, created_at) VALUES (?,1,1,'x')").run(`h${i}`);
    expect(relevanceReport(t2.db).meetsTarget).toBe(false);
  });
});

// US-07 Delete my profile · F-6 · NFR01(b)
describe("US-07 profile deletion (TC-24, TC-25)", () => {
  it("TC-24: confirming Delete Profile signs the student out and removes the record", async () => {
    const t = setup();
    const { agent, csrf, id } = await t.login("leaving@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    const res = await agent.post("/profile/delete").type("form").send({ _csrf: csrf, confirm: "DELETE" }).expect(303);
    expect(String(res.headers["set-cookie"])).toMatch(/spartan_sid=;/);
    for (const table of ["users WHERE id=?", "user_interests WHERE user_id=?", "sessions WHERE user_id=?", "verification_tokens WHERE user_id=?"]) {
      expect(t.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get(id), table).toMatchObject({ n: 0 });
    }
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email='leaving@sjsu.edu'").get()).toMatchObject({ n: 0 });
    await agent.get("/dashboard").expect(303);
  });

  it("TC-24 (guard): delete without typing DELETE changes nothing", async () => {
    const t = setup();
    const { agent, csrf, id } = await t.login("staying@sjsu.edu");
    await agent.post("/profile/delete").type("form").send({ _csrf: csrf, confirm: "" }).expect(400);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM users WHERE id=?").get(id)).toMatchObject({ n: 1 });
  });

  it("TC-25: a deleted student no longer appears in anyone's matches, immediately", async () => {
    const t = setup();
    const viewer = t.student("viewer@sjsu.edu", ["gaming"]);
    const { agent, csrf, id } = await t.login("leaving@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"], matching_opt_in: "on" });
    expect(findMatches(t.db, viewer).map((m) => m.id)).toContain(id);
    await agent.post("/profile/delete").type("form").send({ _csrf: csrf, confirm: "DELETE" });
    expect(findMatches(t.db, viewer).map((m) => m.id)).not.toContain(id);
  });
});
