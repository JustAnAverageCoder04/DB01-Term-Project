# Member 5 — Sprint 2 results (Module 10, hospital blood requests)

Run on 4 December 2026 on a freshly reset and seeded database.

| Gate | Result | Evidence |
| --- | --- | --- |
| `pnpm typecheck` | clean | `results/typecheck-latest.txt` |
| `pnpm test` | **474 / 474 pass** (408 earlier + 66 new) | `results/unit-tests-latest.txt` |
| `pnpm build` | succeeds; H-03..H-07 routes present | `results/production-build-latest.txt` |
| `node scripts/verify-requests.mjs` | **131 / 131 pass** | `results/requests-api-latest.txt`, `.json` |
| `verify-api-lifecycle.mjs` | 29 / 29 pass | regression |
| `verify-search.mjs` | 34 / 34 pass | regression |
| `verify-inventory.mjs` | 38 / 38 pass | regression |
| `verify-campaigns.mjs` | 109 / 109 pass | regression |

## New unit tests — `tests/member-5/unit/request-rules.test.ts` (66)

Karachi time helpers · request numbers · H-03 validation (every field, boundaries, several errors at once, patient
name never read) · delivery date (required, today, yesterday, after needed-by, same day, impossible date, Karachi
midnight) · statuses and transitions (all combinations) · edit rules (unchanged dates, below received, closed) ·
changed fields · partial units · cancel reason · expiry · filters and list ordering · donor contact privacy · offers
total · UUID check.

## Live checks — `scripts/verify-requests.mjs` (131)

Access control (anonymous, bank, donor, organizer, unverified, CSRF) · H-03 page and 16 validation cases · create,
request numbers · H-04, H-05, H-07 pages and filters · H-01 · H-06 edit rules and history · partial → fulfilled,
cancel, closed requests refuse everything · outcome validation · isolation (unknown / malformed id) · **Member 2
integration** (A-07 request tab, flag, duplicate 409, unknown 404, dismiss, second flag, hide needs a reason, hide
cancels with the admin reason, history row, hospital notification) · demo data in all five statuses · Urdu pages.

## Defect found and fixed

A numeric `units` in a JSON body (4 instead of "4") was treated as empty ("required"). Found by the new unit tests;
fixed with `isBlank()` in `rules.ts`; all tests rerun green.

## Not exercised

Bank offers, donor responses and donors-notified count need Modules 12 and 13 (tables not created yet); the screens
show their empty states. Their expected schemas are in `docs/member-5/MODULE-10-HOSPITAL-REQUESTS.md` §8.
