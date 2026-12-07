// TC-16 / NFR03 / US-02 AC4: 200 concurrent users for 15 minutes; p95 of Discover Peers <= 2.0 s.
// Prepare: seed N verified load-test students and export their session cookies, e.g.
//   npm run seed -- --demo   (or a dedicated load fixture), then
//   k6 run -e BASE_URL=https://staging.example -e SESSIONS=sid1,sid2,... tests/load/discover-peers.k6.js
import http from "k6/http";
import { check } from "k6";

export const options = {
  scenarios: {
    discover: { executor: "constant-vus", vus: 200, duration: "15m" },
  },
  thresholds: {
    "http_req_duration{name:discover}": ["p(95)<2000"],
    checks: ["rate>0.99"],
  },
};

const BASE = __ENV.BASE_URL || "http://localhost:3000";
const SESSIONS = (__ENV.SESSIONS || "").split(",").filter(Boolean);

export default function () {
  const sid = SESSIONS[(__VU - 1) % Math.max(SESSIONS.length, 1)];
  const res = http.get(`${BASE}/peers`, { headers: { Cookie: `spartan_sid=${sid}` }, redirects: 0, tags: { name: "discover" } });
  check(res, { "status 200": (r) => r.status === 200 });
}
