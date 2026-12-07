# Traceability: Deliverable 2 to code and tests

| Student need | Requirement | Use case | Story / AC | Test (file) |
|---|---|---|---|---|
| Record my interests so matches are relevant | F-1 | UC-2 | US-01 AC1-AC4 | TC-01 to TC-07 (`tests/profile.test.ts`) |
| Onboarding is quick to learn | NFR02 | UC-2 | US-01 AC5 | UT-1 (manual timed test, 5 students); verify redirects to onboarding (`tests/profile.test.ts`) |
| Find peers who share my interests | F-2 | UC-1 | US-02 AC1-AC3 | TC-13 to TC-15 (`tests/matching.test.ts`) |
| See my matches fast | NFR03 | UC-1 | US-02 AC4 | TC-16 (`tests/load/discover-peers.k6.js`) |
| Find resources without visiting many sites | F-3 | UC-4 | US-03 AC1-AC3 | TC-17 to TC-19 (`tests/resources.test.ts`) |
| See resources relevant to me | F-1, F-3 | UC-4 | US-05 AC1-AC2 | TC-20, TC-21 (`tests/resources.test.ts`) |
| Only real SJSU students get in | F-4, NFR01(a), C-1 | UC-3 | US-04 AC1-AC5 | TC-08 to TC-12 (`tests/verification.test.ts`) |
| Matches are actually relevant (KR2) | F-5, NFR04 | UC-5 | US-06 AC1-AC2 | TC-22, TC-23, PM-1 logic (`tests/ratings-deletion.test.ts`); PM-1 live at `/admin/pilot` |
| I control my own data | F-6, NFR01(b), C-1 | UC-6 | US-07 AC1-AC2 | TC-24, TC-25 (`tests/ratings-deletion.test.ts`) |
| Listings stay accurate | F-7 | UC-7 | US-08 AC1-AC2 | TC-26, TC-27 (`tests/admin-leader.test.ts`) |
| Orientation groups can join easily | F-8, C-3 | UC-8 | US-09 AC1-AC2 | TC-28, TC-29 (`tests/admin-leader.test.ts`) |
| Reach a matched peer without sharing my email (scope change, see `docs/scope-change-messaging.md`) | F-9, C-1 | UC-9 | US-10 AC1-AC8 | TC-30 to TC-37 (`tests/messaging.test.ts`) |

## Constraints in code

- **C-1 zero public profile / FERPA:** there is no public page for any student. Match cards only carry fields the peer turned on (`show_name`, `show_major`, `show_type`); email is never shown. Ratings store no rater id. Activity events store no user id. Unverified accounts are purged after 7 days (`src/services/purge.ts`).
- **C-2 8-week pilot:** web only, single Node process, SQLite file.
- **C-3 distribution:** `/join/:code` links; general `/register` is the fallback.
- **C-4 no AI:** `findMatches` is a SQL overlap count.
- **C-5 SammyApp:** no SammyApp data or login is used.
