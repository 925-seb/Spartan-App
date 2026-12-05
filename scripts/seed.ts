/**
 * Seeds the directory with SAMPLE listings and (with --demo) fake verified students.
 * The listings below are placeholders: the Directory Administrator must confirm every
 * name, location and description against official SJSU sources before the pilot.
 */
import { openDb } from "../src/db.js";
import { loadConfig } from "../src/config.js";
import { systemClock } from "../src/clock.js";
import { upsertResource } from "../src/domain/resources.js";
import { saveProfile } from "../src/domain/profile.js";

const config = loadConfig();
const db = openDb(config.databasePath);

const SAMPLE = [
  { name: "Peer Connections", category: "Academic Support", location: "Verify location", description: "Peer tutoring and mentoring for SJSU courses.", tags: ["study-groups", "undecided", "first-gen"] },
  { name: "Writing Center", category: "Academic Support", location: "Verify location", description: "One-on-one help with essays, reports and research papers.", tags: ["journalism-media", "study-groups"] },
  { name: "Counseling and Psychological Services", category: "Health & Wellness", location: "Student Wellness Center (verify)", description: "Confidential counseling, workshops and crisis support for students.", tags: ["first-gen", "transfer-community", "commuter-life"] },
  { name: "Spartan Recreation & Aquatic Center", category: "Health & Wellness", location: "Verify location", description: "Gym, pool, group fitness and intramural sports.", tags: ["fitness", "intramural-sports"] },
  { name: "Career Center", category: "Career", location: "Verify location", description: "Resume reviews, internship search, career fairs and advising.", tags: ["career-internships", "business", "engineering", "computer-science"] },
  { name: "Financial Aid and Scholarship Office", category: "Financial Aid", location: "Verify location", description: "FAFSA and Dream Act help, scholarships and aid questions.", tags: ["first-gen", "transfer-community"] },
  { name: "Spartan Food Pantry", category: "Financial Aid", location: "Verify location", description: "Free groceries and basic-needs support for students.", tags: ["commuter-life", "first-gen", "volunteering"] },
  { name: "Student Involvement (clubs directory)", category: "Clubs & Organizations", location: "Student Union (verify)", description: "Find and join registered student organizations.", tags: ["cultural-clubs", "gaming", "music", "anime-comics", "photography", "entrepreneurship"] },
  { name: "Transfer student programs", category: "Identity & Community Centers", location: "Verify location", description: "Events and advising for students who transferred to SJSU.", tags: ["transfer-community"] },
  { name: "King Library research help", category: "Tech & Library", location: "Dr. Martin Luther King, Jr. Library", description: "Research consultations, study rooms and tech lending.", tags: ["research", "study-groups", "biology", "psychology"] },
  { name: "Commuter student resources", category: "Housing & Commuter", location: "Verify location", description: "Transit passes, parking info and commuter lounges.", tags: ["commuter-life"] },
];

const existing = (db.prepare("SELECT COUNT(*) AS n FROM resources").get() as { n: number }).n;
if (existing === 0) {
  for (const r of SAMPLE) upsertResource(db, systemClock, { ...r, url: "" });
  console.log(`Seeded ${SAMPLE.length} sample listings.`);
} else console.log(`Directory already has ${existing} listings; skipped.`);

if (process.argv.includes("--demo")) {
  const demo: [string, string, string[], string, string][] = [
    ["demo.alex@sjsu.edu", "Alex", ["computer-science", "gaming", "fitness"], "Computer Science", "freshman"],
    ["demo.bri@sjsu.edu", "Bri", ["computer-science", "gaming", "anime-comics"], "Software Engineering", "transfer"],
    ["demo.chris@sjsu.edu", "Chris", ["business", "entrepreneurship", "fitness"], "Business", "freshman"],
    ["demo.dana@sjsu.edu", "Dana", ["biology", "hiking-outdoors", "volunteering"], "Biology", "transfer"],
    ["demo.eli@sjsu.edu", "Eli", ["gaming", "music", "transfer-community"], "Music", "transfer"],
  ];
  const now = systemClock.now().toISOString();
  for (const [email, name, interests, major, type] of demo) {
    db.prepare("INSERT OR IGNORE INTO users (email, verified, created_at, verified_at) VALUES (?, 1, ?, ?)").run(email, now, now);
    const { id } = db.prepare("SELECT id FROM users WHERE email=?").get(email) as { id: number };
    saveProfile(db, id, interests, { display_name: name, major, student_type: type as any, show_name: true, show_major: true, show_type: true, matching_opt_in: true });
  }
  console.log(`Seeded ${demo.length} demo students (fake, for local testing only).`);
}
