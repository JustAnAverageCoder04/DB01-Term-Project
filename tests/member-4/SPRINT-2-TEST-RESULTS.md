# Member 4 — Sprint 2 test results (Module 13)

**Run on:** 4 December 2026 · fresh `pnpm db:reset && pnpm db:seed`

| Check | Result |
| --- | --- |
| `pnpm typecheck` | clean |
| `pnpm test` | **542 / 542 pass** (474 before + 68 new in `tests/member-4/unit/matching-rules.test.ts`) |
| `pnpm build` | succeeds; the new routes are listed |
| `node scripts/verify-matching.mjs` | **82 / 82** (raw: `results/matching-api-latest.json`) |
| Earlier live scripts (no regression) | requests 131/131 · campaigns 109/109 · inventory 38/38 · search 34/34 · api-lifecycle 29/29 |

## What the 68 unit tests cover
Compatibility (all groups, A+ red cells example, platelets/plasma same group, edited table, missing group) · distance (30/15 km, +10 km extension, unknown area, custom limits) · who matches (Available, notices, already responded, inactive, Planned) · 90-day interval (89/90 days) · scoring (60/40, 180-day cap, bounds 0..1, normalised weights) · ranking (near before far, rested before recent, stable ties, input-order independent) · waves (Critical all, Urgent 50, next 50) · escalation timing (29/30 min, 119/120 min, willing count, once only, closed, Planned) · D-01 relevance and ordering · response transitions · privacy · eligibility wording.

## What the 82 live checks cover
Access control (anonymous 401, wrong role 403, CSRF 403) · a Critical O- request matched and visible to compatible donors, not to an A+ donor · a recent donor, an Unavailable donor and a notices-off donor still see the list · list rows have distance, urgency and Verified mark but no hospital phone · detail 404 for irrelevant donors and bad ids · **no donor name or phone on the hospital pages before Willing; shown after; gone after Withdraw** · every response transition including 409s · closed request refuses responses and leaves D-01 but stays readable for a donor who answered · availability toggle (valid, invalid, saved) · Planned and Urgent requests · Urdu pages · eligibility sentence on D-01 and D-02.

## Not covered by an automatic check
* The 2-hour and 30-minute escalations are proved by unit tests (timing logic) but not waited out live.
* The designated bank's willing-donor view (see the Module 13 document, section 9).
