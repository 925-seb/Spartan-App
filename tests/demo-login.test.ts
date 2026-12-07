import { describe, it, expect } from "vitest";
import request from "supertest";
import { setup } from "./helpers.js";
import { setupDemo } from "../src/domain/demo.js";

const demo = { enabled: true, email: "demo@spartanapp.test", password: "SpartanDemo2026!" };

describe("reviewer demo sign-in (email + password)", () => {
  it("signs in with the made-up email and password and reaches every area", async () => {
    const t = setup({ demo });
    setupDemo(t.db, t.clock, t.config);
    const agent = request.agent(t.app);
    const res = await agent.post("/login").type("form").send({ email: demo.email, password: demo.password }).expect(303);
    expect(res.headers.location).toBe("/dashboard");
    const peers = await agent.get("/peers").expect(200);
    expect(peers.text).toContain("Alex"); // fake demo students share interests with the demo account
    await agent.get("/recommended").expect(200);
    await agent.get("/resources?category=" + encodeURIComponent("Student Services")).expect(200);
    await agent.get("/admin/resources").expect(200);
    await agent.get("/admin/pilot").expect(200);
    await agent.get("/leader").expect(200);
  });

  it("rejects a wrong password with a generic message", async () => {
    const t = setup({ demo });
    setupDemo(t.db, t.clock, t.config);
    const res = await request(t.app).post("/login").type("form").send({ email: demo.email, password: "wrong" }).expect(401);
    expect(res.text).toContain("Email or password is incorrect.");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("students who verify by email link have no password and cannot use /login", async () => {
    const t = setup({ demo });
    await t.login("student@sjsu.edu");
    await request(t.app).post("/login").type("form").send({ email: "student@sjsu.edu", password: "" }).expect(401);
  });

  it("is switched off unless DEMO_LOGIN is enabled", async () => {
    const t = setup({ demo: { ...demo, enabled: false } });
    setupDemo(t.db, t.clock, t.config);
    await request(t.app).get("/login").expect(303).expect("location", "/register");
    await request(t.app).post("/login").type("form").send({ email: demo.email, password: demo.password }).expect(303).expect("location", "/register");
  });

  it("recreates the demo account if a reviewer deleted it (US-07 stays testable)", async () => {
    const t = setup({ demo });
    setupDemo(t.db, t.clock, t.config);
    const agent = request.agent(t.app);
    await agent.post("/login").type("form").send({ email: demo.email, password: demo.password }).expect(303);
    const csrf = /name="_csrf" value="([^"]+)"/.exec((await agent.get("/profile")).text)![1];
    await agent.post("/profile/delete").type("form").send({ _csrf: csrf, confirm: "DELETE" }).expect(303);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM users WHERE email=?").get(demo.email)).toMatchObject({ n: 0 });
    await request(t.app).post("/login").type("form").send({ email: demo.email, password: demo.password }).expect(303);
  });

  it("locks out after 10 failed attempts", async () => {
    const t = setup({ demo });
    setupDemo(t.db, t.clock, t.config);
    for (let i = 0; i < 10; i++) await request(t.app).post("/login").type("form").send({ email: demo.email, password: "nope" }).expect(401);
    await request(t.app).post("/login").type("form").send({ email: demo.email, password: demo.password }).expect(429);
  });

  it("stores only a scrypt hash, never the password", () => {
    const t = setup({ demo });
    setupDemo(t.db, t.clock, t.config);
    const row = t.db.prepare("SELECT password_hash FROM users WHERE email=?").get(demo.email) as any;
    expect(row.password_hash).toMatch(/^scrypt\$/);
    expect(row.password_hash).not.toContain(demo.password);
  });
});

describe("demo mode", () => {
  it("one click enters demo mode, shows the banner, and reaches every screen", async () => {
    const t = setup({ demo });
    const agent = request.agent(t.app);
    const res = await agent.post("/demo").expect(303);
    expect(res.headers.location).toMatch(/^\/dashboard/);
    const dash = await agent.get("/dashboard").expect(200);
    expect(dash.text).toContain("Demo mode");
    expect((await agent.get("/peers")).text).toContain("Alex");
    await agent.get("/admin/resources").expect(200);
  });

  it("reset restores the starting profile", async () => {
    const t = setup({ demo });
    const agent = request.agent(t.app);
    await agent.post("/demo");
    const csrf = /name="_csrf" value="([^"]+)"/.exec((await agent.get("/profile")).text)![1];
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["biology"], matching_opt_in: "on" }).expect(303);
    await agent.post("/demo/reset").type("form").send({ _csrf: csrf }).expect(303);
    const p = await agent.get("/profile");
    expect(p.text).toMatch(/value="gaming" checked/);
    expect(p.text).not.toMatch(/value="biology" checked/);
  });

  it("real students never see the demo banner and cannot reset the demo", async () => {
    const t = setup({ demo });
    const s = await t.login("student@sjsu.edu");
    expect((await s.agent.get("/dashboard")).text).not.toContain("Demo mode");
    await s.agent.post("/demo/reset").type("form").send({ _csrf: s.csrf }).expect(303).expect("location", "/");
  });

  it("demo mode is unavailable when DEMO_LOGIN is off", async () => {
    const t = setup({ demo: { ...demo, enabled: false } });
    await request(t.app).post("/demo").expect(303).expect("location", "/register");
  });

  it("the login page shows the demo credentials", async () => {
    const t = setup({ demo });
    const res = await request(t.app).get("/login").expect(200);
    expect(res.text).toContain(demo.email);
    expect(res.text).toContain(demo.password);
  });
});

describe("demo messaging", () => {
  it("demo mode has a welcome message and can reply", async () => {
    const t = setup({ demo });
    const agent = request.agent(t.app);
    await agent.post("/demo");
    const inbox = await agent.get("/messages").expect(200);
    expect(inbox.text).toContain("Alex");
    const alex = (t.db.prepare("SELECT id FROM users WHERE email='demo.alex@spartanapp.test'").get() as any).id;
    const page = await agent.get(`/messages/${alex}`).expect(200);
    const csrf = /name="_csrf" value="([^"]+)"/.exec(page.text)![1];
    await agent.post(`/messages/${alex}`).type("form").send({ _csrf: csrf, body: "Sounds fun!" }).expect(303);
  });
});
