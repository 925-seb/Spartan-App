import { describe, it, expect } from "vitest";
import { setup, ten, eleven } from "./helpers.js";
import { validateInterests } from "../src/domain/profile.js";
import { getInterests } from "../src/domain/profile.js";

// US-01 Save my interests · F-1 · UC-2 · Section 2 boundary values
describe("US-01 interest profile (TC-01 to TC-07)", () => {
  it("unit: boundary classes 0, 1, 5, 10, 11", () => {
    expect(validateInterests([])).toEqual({ ok: false, error: "Add at least one interest so we can match you" });
    expect(validateInterests(["gaming"]).ok).toBe(true);
    expect(validateInterests(ten.slice(0, 5)).ok).toBe(true);
    expect(validateInterests(ten).ok).toBe(true);
    expect(validateInterests(eleven)).toEqual({ ok: false, error: "Choose up to 10 interests" });
    expect(validateInterests(["not-a-real-interest"]).ok).toBe(false);
  });

  it("TC-01: saving a matching profile with 0 interests shows the error and saves nothing", async () => {
    const t = setup();
    const { agent, csrf, id } = await t.login("a@sjsu.edu");
    const res = await agent.post("/profile").type("form").send({ _csrf: csrf, display_name: "A" }).expect(400);
    expect(res.text).toContain("Add at least one interest so we can match you");
    expect(getInterests(t.db, id)).toEqual([]);
    expect((t.db.prepare("SELECT has_profile, display_name FROM users WHERE id=?").get(id) as any)).toMatchObject({ has_profile: 0, display_name: null });
  });

  for (const [tc, n] of [["TC-02", 1], ["TC-03", 5], ["TC-04", 10]] as const) {
    it(`${tc}: saving ${n} interest(s) is stored and confirmed`, async () => {
      const t = setup();
      const { agent, csrf, id } = await t.login("a@sjsu.edu");
      const res = await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ten.slice(0, n) }).expect(303);
      expect(res.headers.location).toContain("flash=");
      const dash = await agent.get(res.headers.location);
      expect(dash.text).toContain("Profile saved");
      expect(getInterests(t.db, id)).toHaveLength(n);
    });
  }

  it("TC-05: an 11th interest shows 'Choose up to 10 interests' and nothing changes", async () => {
    const t = setup();
    const { agent, csrf, id } = await t.login("a@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] }).expect(303);
    const res = await agent.post("/profile").type("form").send({ _csrf: csrf, interests: eleven }).expect(400);
    expect(res.text).toContain("Choose up to 10 interests");
    expect(getInterests(t.db, id)).toEqual(["gaming"]);
  });

  it("TC-06: skipping during onboarding creates the account, excluded from matching both ways", async () => {
    const t = setup();
    t.student("peer@sjsu.edu", ["gaming"]);
    const { agent, csrf, id } = await t.login("a@sjsu.edu");
    await agent.post("/profile/skip").type("form").send({ _csrf: csrf }).expect(303);
    expect(t.db.prepare("SELECT verified, has_profile FROM users WHERE id=?").get(id)).toMatchObject({ verified: 1, has_profile: 0 });
    const peers = await agent.get("/peers").expect(200);
    expect(peers.text).not.toContain("peer</h2>");
    // and the skipping student appears in no one's matches
    const { findMatches } = await import("../src/domain/matching.js");
    const peerId = (t.db.prepare("SELECT id FROM users WHERE email='peer@sjsu.edu'").get() as any).id;
    expect(findMatches(t.db, peerId).map((m) => m.id)).not.toContain(id);
  });

  it("TC-07: reopening a saved profile shows the saved interests", async () => {
    const t = setup();
    const { agent, csrf } = await t.login("a@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming", "music"] }).expect(303);
    const res = await agent.get("/profile").expect(200);
    expect(res.text).toMatch(/value="gaming" checked/);
    expect(res.text).toMatch(/value="music" checked/);
    expect(res.text).not.toMatch(/value="fitness" checked/);
  });

  it("new students are sent straight to onboarding after verifying (NFR02 support)", async () => {
    const t = setup();
    const agent = (await import("supertest")).default.agent(t.app);
    await agent.post("/register").type("form").send({ email: "new@sjsu.edu" });
    const res = await agent.get(`/verify?token=${encodeURIComponent(t.lastToken())}`).expect(303);
    expect(res.headers.location).toBe("/profile?onboarding=1");
  });
});
