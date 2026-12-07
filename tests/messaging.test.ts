import { describe, it, expect } from "vitest";
import { setup } from "./helpers.js";
import { findMatches } from "../src/domain/matching.js";
import { HOUR } from "../src/clock.js";

// F-9 / US-10 Direct messaging between matched peers (opt-in)
async function pair(t: ReturnType<typeof setup>, opts: { meOn?: boolean; peerOn?: boolean; shared?: boolean } = {}) {
  const { meOn = true, peerOn = true, shared = true } = opts;
  const peer = t.student("peer@sjsu.edu", [shared ? "gaming" : "biology"], { name: "Pat" });
  t.db.prepare("UPDATE users SET messaging_opt_in=? WHERE id=?").run(peerOn ? 1 : 0, peer);
  const me = await t.login("me@sjsu.edu");
  await me.agent.post("/profile").type("form").send({ _csrf: me.csrf, interests: ["gaming"], matching_opt_in: "on", ...(meOn ? { messaging_opt_in: "on" } : {}) }).expect(303);
  return { me, peer };
}
const count = (t: ReturnType<typeof setup>) => (t.db.prepare("SELECT COUNT(*) AS n FROM messages").get() as { n: number }).n;

describe("US-10 direct messages", () => {
  it("AC1: messages are off by default for new students", async () => {
    const t = setup();
    const me = await t.login("new@sjsu.edu");
    expect(t.db.prepare("SELECT messaging_opt_in FROM users WHERE id=?").get(me.id)).toMatchObject({ messaging_opt_in: 0 });
    const p = await me.agent.get("/profile");
    expect(p.text).not.toMatch(/name="messaging_opt_in" checked/);
  });

  it("AC2: two matched students who both opted in can message; the peer sees it unread in their inbox", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    expect((await me.agent.get("/peers")).text).toContain(`href="/messages/${peer}"`);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "Hi Pat! Want to join the gaming club?" }).expect(303);
    const row = t.db.prepare("SELECT * FROM messages").get() as any;
    expect(row).toMatchObject({ sender_id: me.id, recipient_id: peer, read_at: null });
    const thread = await me.agent.get(`/messages/${peer}`).expect(200);
    expect(thread.text).toContain("Want to join the gaming club?");
  });

  it("AC3: if I haven't opted in, I can't send and I'm told how to turn messages on", async () => {
    const t = setup();
    const { me, peer } = await pair(t, { meOn: false });
    const res = await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "hello" }).expect(400);
    expect(res.text).toContain("Turn on messages in your profile");
    expect(count(t)).toBe(0);
  });

  it("AC4: if the peer hasn't opted in, nobody can message them", async () => {
    const t = setup();
    const { me, peer } = await pair(t, { peerOn: false });
    const res = await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "hello" }).expect(400);
    expect(res.text).toContain("turned on messages.");
    expect(count(t)).toBe(0);
  });

  it("AC5: students who are not matched cannot message each other, even by direct URL", async () => {
    const t = setup();
    const { me, peer } = await pair(t, { shared: false });
    await me.agent.get(`/messages/${peer}`).expect(404);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "hello" }).expect(404);
    expect(count(t)).toBe(0);
  });

  it("AC6: turning messages off stops new messages but keeps the conversation readable", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "first" }).expect(303);
    t.db.prepare("UPDATE users SET messaging_opt_in=0 WHERE id=?").run(peer);
    const res = await me.agent.get(`/messages/${peer}`).expect(200);
    expect(res.text).toContain("first");
    expect(res.text).not.toContain('name="body"');
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "second" }).expect(400);
    expect(count(t)).toBe(1);
  });

  it("AC7: blocking hides the conversation and removes each student from the other's matches", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "hey" });
    await me.agent.post(`/messages/${peer}/block`).type("form").send({ _csrf: me.csrf }).expect(303);
    expect(findMatches(t.db, me.id).map((m) => m.id)).not.toContain(peer);
    expect(findMatches(t.db, peer).map((m) => m.id)).not.toContain(me.id);
    expect((await me.agent.get("/messages")).text).not.toContain("Pat");
  });

  it("AC8: reporting a received message sends it to the admin, who can pause the sender", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    const msgId = Number(t.db.prepare("INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)").run(peer, me.id, "rude text", t.clock.now().toISOString()).lastInsertRowid);
    await me.agent.post(`/messages/${peer}/report/${msgId}`).type("form").send({ _csrf: me.csrf, reason: "harassment" }).expect(303);
    const admin = await t.login("admin@sjsu.edu");
    const page = await admin.agent.get("/admin/reports").expect(200);
    expect(page.text).toContain("rude text");
    expect(page.text).not.toContain("me@sjsu.edu");
    const rid = (t.db.prepare("SELECT id FROM message_reports").get() as any).id;
    await admin.agent.post(`/admin/reports/${rid}`).type("form").send({ _csrf: admin.csrf, suspend: "1" }).expect(303);
    expect(t.db.prepare("SELECT messaging_suspended FROM users WHERE id=?").get(peer)).toMatchObject({ messaging_suspended: 1 });
  });

  it("a student can only report messages they received", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "mine" });
    const mid = (t.db.prepare("SELECT id FROM messages").get() as any).id;
    await me.agent.post(`/messages/${peer}/report/${mid}`).type("form").send({ _csrf: me.csrf, reason: "x" });
    expect(t.db.prepare("SELECT COUNT(*) AS n FROM message_reports").get()).toMatchObject({ n: 0 });
  });

  it("empty, too long, and too many messages are refused", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "   " }).expect(400);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "x".repeat(1001) }).expect(400);
    for (let i = 0; i < 30; i++) await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: `m${i}` }).expect(303);
    const res = await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "one more" }).expect(400);
    expect(res.text).toContain("too fast");
    t.clock.advance(HOUR + 1);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "later" }).expect(303);
  });

  it("message text is escaped (no HTML injection)", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "<script>alert(1)</script>" });
    const res = await me.agent.get(`/messages/${peer}`);
    expect(res.text).not.toContain("<script>alert(1)</script>");
    expect(res.text).toContain("&lt;script&gt;");
  });

  it("deleting a profile deletes the messages it sent and received (F-6)", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    await me.agent.post(`/messages/${peer}`).type("form").send({ _csrf: me.csrf, body: "bye" });
    await me.agent.post("/profile/delete").type("form").send({ _csrf: me.csrf, confirm: "DELETE" }).expect(303);
    expect(count(t)).toBe(0);
  });

  it("the nav shows an unread count", async () => {
    const t = setup();
    const { me, peer } = await pair(t);
    t.db.prepare("INSERT INTO messages (sender_id, recipient_id, body, created_at) VALUES (?,?,?,?)").run(peer, me.id, "hi", t.clock.now().toISOString());
    expect((await me.agent.get("/dashboard")).text).toMatch(/Messages <span class="count">1<\/span>/);
    await me.agent.get(`/messages/${peer}`);
    expect((await me.agent.get("/dashboard")).text).not.toMatch(/class="count"/);
  });
});
