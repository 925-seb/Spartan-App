/**
 * Seeds the resource directory and, with --demo, fake verified students for local testing.
 * Data lives in src/seed-data.ts. Running again fills in missing official links
 * without overwriting anything a Directory Administrator edited.
 */
import { openDb } from "../src/db.js";
import { loadConfig } from "../src/config.js";
import { systemClock } from "../src/clock.js";
import { seedResources, seedDemoStudents } from "../src/domain/demo.js";
import { SAMPLE_RESOURCES, DEMO_STUDENTS } from "../src/seed-data.js";

const db = openDb(loadConfig().databasePath);
const added = seedResources(db, systemClock);
if (added) console.log(`Seeded ${added} listings.`);
else {
  const set = db.prepare("UPDATE resources SET url=? WHERE name=? AND (url IS NULL OR url='')");
  for (const r of SAMPLE_RESOURCES) set.run(r.url, r.name);
  console.log("Directory already has listings; filled in missing official links.");
}
if (process.argv.includes("--demo")) {
  seedDemoStudents(db, systemClock);
  console.log(`Seeded ${DEMO_STUDENTS.length} demo students (fake, for local testing only).`);
}
