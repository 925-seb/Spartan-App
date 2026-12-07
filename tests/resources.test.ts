import { describe, it, expect } from "vitest";
import { setup } from "./helpers.js";
import { upsertResource, setArchived } from "../src/domain/resources.js";

const add = (t: ReturnType<typeof setup>, name: string, category: string, tags: string[]) =>
  upsertResource(t.db, t.clock, { name, category, location: `${name} Hall`, description: `${name} description`, url: "", tags });

// US-03 Browse campus resources · US-05 Recommended for You · F-3 · UC-4
describe("US-03 / US-05 resources (TC-17 to TC-21)", () => {
  it("TC-17: picking a category shows only that category's listings", async () => {
    const t = setup();
    add(t, "TutorPlace", "Academic Resources", ["study-groups"]);
    add(t, "GymPlace", "Student Services", ["fitness"]);
    const { agent } = await t.login("me@sjsu.edu");
    const res = await agent.get("/resources?category=" + encodeURIComponent("Academic Resources")).expect(200);
    expect(res.text).toContain("TutorPlace");
    expect(res.text).not.toContain("GymPlace");
  });

  it("TC-18: opening a listing shows its name, location, and description", async () => {
    const t = setup();
    const id = add(t, "TutorPlace", "Academic Resources", ["study-groups"]);
    const { agent } = await t.login("me@sjsu.edu");
    const res = await agent.get(`/resources/${id}`).expect(200);
    for (const s of ["TutorPlace", "TutorPlace Hall", "TutorPlace description"]) expect(res.text).toContain(s);
  });

  it("TC-19: an empty category (or only archived listings) shows 'No resources found'", async () => {
    const t = setup();
    const id = add(t, "OldPlace", "Campus Facilities", ["career-internships"]);
    setArchived(t.db, id, true);
    const { agent } = await t.login("me@sjsu.edu");
    const res = await agent.get("/resources?category=" + encodeURIComponent("Campus Facilities")).expect(200);
    expect(res.text).toContain("No resources found");
    expect(res.text).not.toContain("OldPlace");
  });

  it("TC-20: Recommended for You shows only listings sharing a tag", async () => {
    const t = setup();
    add(t, "GamingClub", "Clubs & Organizations", ["gaming"]);
    add(t, "BioLab", "Academic Resources", ["biology"]);
    const { agent, csrf } = await t.login("me@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    const res = await agent.get("/recommended").expect(200);
    expect(res.text).toContain("GamingClub");
    expect(res.text).toContain("GamingClub Hall");
    expect(res.text).not.toContain("BioLab");
  });

  it("TC-21: no matching listing shows 'No matching resources yet' with a browse link", async () => {
    const t = setup();
    add(t, "BioLab", "Academic Resources", ["biology"]);
    const { agent, csrf } = await t.login("me@sjsu.edu");
    await agent.post("/profile").type("form").send({ _csrf: csrf, interests: ["gaming"] });
    const res = await agent.get("/recommended").expect(200);
    expect(res.text).toContain("No matching resources yet");
    expect(res.text).toContain('href="/resources"');
  });
});
