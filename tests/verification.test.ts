import { describe, it, expect } from "vitest";
import request from "supertest";
import { setup } from "./helpers.js";
import { HOUR, MINUTE } from "../src/clock.js";
import { isAllowedEmail } from "../src/domain/tokens.js";

// US-04 Verify my SJSU email · F-4 · UC-3 · NFR01(a)
describe("US-04 email verification (TC-08 to TC-12)", () => {
  it("unit: only exact @sjsu.edu addresses are allowed", () => {
    expect(isAllowedEmail("first.last@sjsu.edu", "sjsu.edu")).toBe(true);
    expect(isAllowedEmail("First.Last@SJSU.EDU", "sjsu.edu")).toBe(true);
    for (const bad of ["a@gmail.com", "a@sjsu.edu.evil.com", "a@mail.sjsu.edu", "a@b@sjsu.edu", "@sjsu.edu", "sjsu.edu"]) {
      expect(isAllowedEmail(bad, "sjsu.edu")).toBe(false);
    }
  });

  it("TC-08: registering with an @sjsu.edu address emails a verification link", async () => {
    const t = setup();
    const res = await request(t.app).post("/register").type("form").send({ email: "new@sjsu.edu" }).expect(200);
    expect(res.text).toContain("Check your inbox");
    expect(t.mailer.sent).toHaveLength(1);
    expect(t.mailer.last().to).toBe("new@sjsu.edu");
    expect(t.mailer.last().text).toMatch(/http:\/\/test\.local\/verify\?token=/);
  });

  it("TC-08 (invalid class): any other domain is rejected and no email is sent", async () => {
    const t = setup();
    const res = await request(t.app).post("/register").type("form").send({ email: "x@gmail.com" }).expect(400);
    expect(res.text).toContain("@sjsu.edu");
    expect(t.mailer.sent).toHaveLength(0);
  });

  it("TC-09: a valid link under 24 hours old verifies the account and opens the app", async () => {
    const t = setup();
    const agent = request.agent(t.app);
    await agent.post("/register").type("form").send({ email: "new@sjsu.edu" });
    t.clock.advance(23 * HOUR + 59 * MINUTE);
    const res = await agent.get(`/verify?token=${encodeURIComponent(t.lastToken())}`).expect(303);
    expect(res.headers["set-cookie"]?.[0]).toMatch(/spartan_sid=.*HttpOnly/);
    expect(t.db.prepare("SELECT verified FROM users WHERE email='new@sjsu.edu'").get()).toMatchObject({ verified: 1 });
    await agent.get("/dashboard").expect(200);
  });

  it("TC-10: a link 24 h 01 min old is denied with the resend notice", async () => {
    const t = setup();
    await request(t.app).post("/register").type("form").send({ email: "new@sjsu.edu" });
    t.clock.advance(24 * HOUR + MINUTE);
    const res = await request(t.app).get(`/verify?token=${encodeURIComponent(t.lastToken())}`).expect(400);
    expect(res.text).toContain("Your verification link has expired.");
    expect(res.text).toContain("Click here to resend.");
    expect(t.db.prepare("SELECT verified FROM users WHERE email='new@sjsu.edu'").get()).toMatchObject({ verified: 0 });
  });

  it("TC-10 (boundary): exactly 24 hours old is already expired", async () => {
    const t = setup();
    await request(t.app).post("/register").type("form").send({ email: "new@sjsu.edu" });
    t.clock.advance(24 * HOUR);
    await request(t.app).get(`/verify?token=${encodeURIComponent(t.lastToken())}`).expect(400);
  });

  it("TC-11: a token with one altered character is denied", async () => {
    const t = setup();
    await request(t.app).post("/register").type("form").send({ email: "new@sjsu.edu" });
    const tok = t.lastToken();
    const altered = (tok[0] === "A" ? "B" : "A") + tok.slice(1);
    const res = await request(t.app).get(`/verify?token=${encodeURIComponent(altered)}`).expect(400);
    expect(res.text).toContain("Invalid verification token. Please request a new link.");
    expect(t.db.prepare("SELECT verified FROM users WHERE email='new@sjsu.edu'").get()).toMatchObject({ verified: 0 });
  });

  it("TC-11 (invalid class): an already-used token is denied", async () => {
    const t = setup();
    await request(t.app).post("/register").type("form").send({ email: "new@sjsu.edu" });
    const tok = t.lastToken();
    await request(t.app).get(`/verify?token=${encodeURIComponent(tok)}`).expect(303);
    const res = await request(t.app).get(`/verify?token=${encodeURIComponent(tok)}`).expect(400);
    expect(res.text).toContain("Invalid verification token");
  });

  it("TC-12: unverified users opening student pages by direct URL are redirected and see no data", async () => {
    const t = setup();
    t.student("someone@sjsu.edu", ["gaming"], { name: "SecretName" });
    const id = (t.db.prepare("SELECT id FROM users").get() as any).id;
    // anonymous visitor
    for (const url of ["/dashboard", "/profile", "/peers", `/peers/${id}`, "/resources", "/resources/1", "/recommended", "/profile/delete", "/admin/resources", "/admin/pilot", "/leader"]) {
      const res = await request(t.app).get(url);
      expect(res.status, url).toBe(303);
      expect(res.headers.location).toBe("/register");
      expect(res.text).not.toContain("SecretName");
    }
  });

  it("TC-12 (registered but unverified session) cannot exist: no session is issued before verification", async () => {
    const t = setup();
    const res = await request(t.app).post("/register").type("form").send({ email: "new@sjsu.edu" });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });
});
