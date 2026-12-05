import { describe, it, expect } from "vitest";
import { setup } from "./helpers.js";
import { findMatches } from "../src/domain/matching.js";

// US-02 Find peers who share my interests · F-2 · UC-1 · BPMN Discover Peers
describe("US-02 privacy-first matching (TC-13 to TC-15)", () => {
  it("TC-13: opted-in matches are shown, ranked by shared interests", async () => {
    const t = setup();
    t.student("one@sjsu.edu", ["gaming"], { name: "OneShared" });
    t.student("three@sjsu.edu", ["gaming", "music", "fitness"], { name: "ThreeShared" });
    t.student("two@sjsu.edu", ["gaming", "music"], { name: "TwoShared" });
    t.student("none@sjsu.edu", ["biology"], { name: "NoneShared" });
    const { agent, csrf } = await t.login("me@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming", "music", "fitness"] }).expect(303);
    const res = await agent.get("/peers").expect(200);
    const order = ["ThreeShared", "TwoShared", "OneShared"].map((n) => res.text.indexOf(n));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(res.text).not.toContain("NoneShared");
  });

  it("TC-14: a peer who opted out of matching is not listed", async () => {
    const t = setup();
    t.student("out@sjsu.edu", ["gaming"], { name: "OptedOut", optIn: false });
    const me = t.student("me@sjsu.edu", ["gaming"]);
    expect(findMatches(t.db, me)).toEqual([]);
  });

  it("TC-15: no shared interests shows 'No matches found' with an edit link", async () => {
    const t = setup();
    t.student("other@sjsu.edu", ["biology"]);
    const { agent, csrf } = await t.login("me@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    const res = await agent.get("/peers").expect(200);
    expect(res.text).toContain("No matches found");
    expect(res.text).toContain('href="/profile"');
  });

  it("zero-public-profile: only fields each peer allows are returned", () => {
    const t = setup();
    const peer = t.student("p@sjsu.edu", ["gaming"]);
    t.db.prepare("UPDATE users SET show_name=0, major='Physics', show_major=0 WHERE id=?").run(peer);
    const me = t.student("me@sjsu.edu", ["gaming"]);
    const [m] = findMatches(t.db, me);
    expect(m).toMatchObject({ id: peer, name: null, major: null, studentType: null, shared: ["gaming"] });
    expect(JSON.stringify(m)).not.toContain("p@sjsu.edu");
  });

  it("unverified students never appear in matches", () => {
    const t = setup();
    const peer = t.student("p@sjsu.edu", ["gaming"]);
    t.db.prepare("UPDATE users SET verified=0 WHERE id=?").run(peer);
    const me = t.student("me@sjsu.edu", ["gaming"]);
    expect(findMatches(t.db, me)).toEqual([]);
  });

  it("a student never matches themself", () => {
    const t = setup();
    const me = t.student("me@sjsu.edu", ["gaming", "music"]);
    expect(findMatches(t.db, me)).toEqual([]);
  });
});
