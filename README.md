# Spartan App

Privacy-first peer discovery and resource navigation for incoming SJSU freshmen and transfer students.
Spartan App works alongside SammyApp and orientation. It does not replace them.

Built from **Deliverable 1 (Planning Report)** and **Deliverable 2 (System Analysis Report)**.

| Team member | Role | Owns in this repo |
|---|---|---|
| Ania Ghori | Finance/Business and Legal/Compliance Lead | Privacy and FERPA (C-1), profile deletion (US-07) |
| Sebastian Oviedo | Product Lead | Onboarding (US-01), resources (US-03), directory (US-08), orientation links (US-09) |
| Fawaz | IT Integration Lead | Email verification and SSO (US-04, `src/routes/auth.ts`) |
| Luis | Technical and AI Lead, Student Outreach Lead | Matching (US-02), recommendations (US-05), ratings and KR2 (US-06) |

## What it does

| Req | Feature | Where |
|---|---|---|
| F-1 | Voluntary interest profile, 1 to 10 interests, Skip allowed | `src/domain/profile.ts`, `/profile` |
| F-2 | Rule-based, privacy-first peer matching ranked by shared interests (no AI) | `src/domain/matching.ts`, `/peers` |
| F-3 | Resources by category, plus Recommended for You | `src/domain/resources.ts`, `/resources`, `/recommended` |
| F-4 | Single-use @sjsu.edu email link, 24-hour expiry; SSO hook for later | `src/domain/tokens.ts`, `/register`, `/verify` |
| F-5 | Anonymous Relevant / Not relevant rating | `src/domain/ratings.ts`, `/peers/:id` |
| F-6 | Delete profile, removed from matches immediately | `/profile/delete` |
| F-7 | Directory Administrator: add, edit, archive listings | `/admin/resources` |
| F-8 | Orientation Student Leader sign-up links, 14-day window | `/leader`, `/join/:code` |
| KR1/KR2 | Anonymous pilot dashboard | `/admin/pilot` |

Out of scope for this release (Deliverable 1): mobile app, SammyApp integration, AI matching, messaging, public feeds, access to student records.

## Run it locally

Requires Node.js 22.13 or newer (uses the built-in `node:sqlite`).

```bash
npm install
```

```bash
npm run seed -- --demo
```

```bash
ADMIN_EMAILS=you@sjsu.edu LEADER_EMAILS=you@sjsu.edu npm run dev
```

Open http://localhost:3000 and register with an `@sjsu.edu` address. With no `SMTP_URL` set, the verification link prints in the terminal. The `--demo` flag adds five fake students so Discover Peers has results.

## Tests

```bash
npm test
```

Every test case in Deliverable 2, Section 6.2, is an automated test named after its ID (TC-01 to TC-29, except TC-16). See [docs/traceability.md](docs/traceability.md).
TC-16 (200 users, 15 minutes, p95 under 2 s) is a [k6](https://k6.io) script in `tests/load/`. UT-1 (usability) and PM-1 (pilot relevance) are measured with people, using `/admin/pilot` for PM-1.

## Configuration

See [.env.example](.env.example). In production set `NODE_ENV=production`, `RATING_SECRET`, `SMTP_URL`, `BASE_URL` (https) and the admin and leader lists.

## Design

Figma screens, the BPMN process and the data model are linked in [docs/design.md](docs/design.md).
