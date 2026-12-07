import { describe, it, expect } from "vitest";
import request from "supertest";
import { setup } from "./helpers.js";
import { DAY, MINUTE } from "../src/clock.js";

const listing = { name: "Peer Mentors", category: "Academic Resources", location: "Library 2F", description: "Mentoring", tags: ["study-groups"] };

// US-08 Keep listings current · F-7 · UC-7
describe("US-08 directory maintenance (TC-26, TC-27)", () => {
  it("TC-26: an admin saves a complete listing and students find it by category and tag", async () => {
    const t = setup();
    const admin = await t.login("admin@sjsu.edu");
    await admin.agent.post("/admin/resources").type("form").send({ _csrf: admin.csrf, ...listing }).expect(303);
    const student = await t.login("s@sjsu.edu");
    await student.agent.post("/profile").type("form").send({ _csrf: student.csrf, interests: ["study-groups"] });
    expect((await student.agent.get("/resources?category=" + encodeURIComponent("Academic Resources"))).text).toContain("Peer Mentors");
    expect((await student.agent.get("/recommended")).text).toContain("Peer Mentors");
  });

  it("TC-27: saving with category blank is rejected and the field is highlighted", async () => {
    const t = setup();
    const admin = await t.login("admin@sjsu.edu");
    const res = await admin.agent.post("/admin/resources").type("form").send({ _csrf: admin.csrf, ...listing, category: "" }).expect(400);
    expect(res.text).toMatch(/class="field invalid"><label for="category">/);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM resources").get()).toMatchObject({ n: 0 });
  });

  it("every required field and the tag rule are enforced", async () => {
    const t = setup();
    const admin = await t.login("admin@sjsu.edu");
    for (const field of ["name", "location", "description"]) {
      await admin.agent.post("/admin/resources").type("form").send({ _csrf: admin.csrf, ...listing, [field]: "" }).expect(400);
    }
    const { tags, ...noTags } = listing; void tags;
    await admin.agent.post("/admin/resources").type("form").send({ _csrf: admin.csrf, ...noTags }).expect(400);
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM resources").get()).toMatchObject({ n: 0 });
  });

  it("edit and archive: archived listings disappear for students", async () => {
    const t = setup();
    const admin = await t.login("admin@sjsu.edu");
    await admin.agent.post("/admin/resources").type("form").send({ _csrf: admin.csrf, ...listing });
    const id = (t.db.prepare("SELECT id FROM resources").get() as any).id;
    await admin.agent.post(`/admin/resources/${id}`).type("form").send({ _csrf: admin.csrf, ...listing, name: "Renamed Mentors" }).expect(303);
    await admin.agent.post(`/admin/resources/${id}/archive`).type("form").send({ _csrf: admin.csrf, archived: "1" }).expect(303);
    const s = await t.login("s@sjsu.edu");
    const res = await s.agent.get("/resources?category=" + encodeURIComponent("Academic Resources"));
    expect(res.text).not.toContain("Renamed Mentors");
    expect(res.text).toContain("No resources found");
  });

  it("students cannot reach admin pages", async () => {
    const t = setup();
    const s = await t.login("s@sjsu.edu");
    await s.agent.get("/admin/resources").expect(403);
    await s.agent.post("/admin/resources").type("form").send({ _csrf: s.csrf, ...listing }).expect(403);
  });

  it("state-changing requests without the CSRF token are refused", async () => {
    const t = setup();
    const admin = await t.login("admin@sjsu.edu");
    await admin.agent.post("/admin/resources").type("form").send(listing).expect(403);
  });
});

// US-09 Share an orientation sign-up link · F-8 · UC-8
describe("US-09 orientation sign-up link (TC-28, TC-29)", () => {
  async function makeLink(t: ReturnType<typeof setup>) {
    const leader = await t.login("leader@sjsu.edu");
    await leader.agent.post("/leader/sessions").type("form").send({ _csrf: leader.csrf, name: "Transfer Orientation A" }).expect(303);
    const page = await leader.agent.get("/leader").expect(200);
    return /\/join\/([A-Za-z0-9_-]+)/.exec(page.text)![1];
  }

  it("TC-28: a leader generates a link; students who open it reach sign-up tagged to the session", async () => {
    const t = setup();
    const code = await makeLink(t);
    const res = await request(t.app).get(`/join/${code}`).expect(200);
    expect(res.text).toContain("Orientation session: Transfer Orientation A");
    await request(t.app).post("/register").type("form").send({ email: "joiner@sjsu.edu", session: code }).expect(200);
    const u = t.db.prepare("SELECT orientation_session_id FROM users WHERE email='joiner@sjsu.edu'").get() as any;
    expect(u.orientation_session_id).not.toBeNull();
  });

  it("TC-29: after the 14-day window the link shows 'This session link has closed' and a general sign-up link", async () => {
    const t = setup();
    const code = await makeLink(t);
    t.clock.advance(14 * DAY - MINUTE);
    await request(t.app).get(`/join/${code}`).expect(200);
    t.clock.advance(MINUTE);
    const res = await request(t.app).get(`/join/${code}`).expect(410);
    expect(res.text).toContain("This session link has closed");
    expect(res.text).toContain('href="/register"');
    await request(t.app).post("/register").type("form").send({ email: "late@sjsu.edu", session: code }).expect(410);
  });

  it("students cannot create orientation links", async () => {
    const t = setup();
    const s = await t.login("s@sjsu.edu");
    await s.agent.get("/leader").expect(403);
  });
});
