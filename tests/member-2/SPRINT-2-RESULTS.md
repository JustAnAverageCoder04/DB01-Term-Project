# Member 2 — Sprint 2 test results

**Modules:** 15 (consolidated administrator inventory) and 16 (reports and oversight)
**Date:** 5 December 2026 (Member 2 rerun after Member 5's Module 10 merge)
**Environment:** Windows · Node 24 · pnpm · Next.js 15.5 · PostgreSQL 16 (PGlite)

## Summary

| Activity | Command | Result |
| --- | --- | --- |
| Unit suite | `node tests/run-all.ts` / `pnpm test` | **559 / 559 pass**, 0 fail, 22 test files |
| Member 2 pure tests | auto-discovered from `tests/member-2/` | Sprint 1's 32 + five Sprint 2 files |
| TypeScript | `pnpm typecheck` | clean |
| Production build | `pnpm build` | compiled successfully; **62 pages**; all new admin/API routes present |
| Migration + seed | `pnpm db:seed` | migrations through `014_offer_release_is_withdrawn` applied; demo requests, batches and flags created |
| Live pages | development server, admin/hospital sessions | `/admin`, `/admin/banks/[id]`, `/admin/flags`, `/admin/audit`, `/admin/reports` (3 tabs), `/admin/settings`, request pages → **200**, no error page |
| Live APIs | development server, admin/hospital/bank/donor sessions | settings save 200; invalid settings 400; flag create 200; duplicate 409; dismiss 200; hide 200; fake ids 404; non-admin 403 |
| Request integration | `node scripts/verify-requests.mjs` | **131 / 131 pass**, including 7 Member 2 checks |

## New unit-test files

| File | Covers |
| --- | --- |
| `tests/member-2/inventory.test.ts` | Aggregation by group/component and bank, expiring windows, low stock, empty/ordering |
| `tests/member-2/settings.test.ts` | Ranges, weights total, areas (empty/duplicate/coordinates), compatibility matrix, expiry windows |
| `tests/member-2/flags.test.ts` | Flag validation, hide/dismiss rules, entity/action guards, label keys |
| `tests/member-2/audit.test.ts` | Filter normalization, paging links, action labels |
| `tests/member-2/reports.test.ts` | PKT today, default/custom/reversed ranges, tab validation |

## Live checks performed

* Admin login; `/admin` contained **Consolidated inventory**, **Waiting for you** and links to two
  bank drill-downs; bank page rendered read-only.
* `/admin/audit` returned rows; `?action=settings_updated` contained the settings audit row.
* `/admin/reports?tab=donations|inventory` rendered aggregates; `?tab=requests` rendered real
  request totals and status/urgency/hospital counts (no guard state).
* `/admin/settings` rendered the form; posting the current settings JSON returned `200`; an empty
  payload returned `400` with field errors.
* Donor created a flag on a campaign (`200`), duplicate would be `409`, admin queue showed it, admin
  dismissed it (`200`), the queue no longer contained it, and the audit log showed
  `flag_created`/`flag_dismissed`.
* Request integration: H-05 showed **Report**, flagging returned `200`, duplicate `409`, unknown
  request `404`; `/admin/flags` showed the request; dismiss left it open; hide with a reason cancelled
  it, wrote request history, notified the hospital and audited `flag_resolved` + `content_hidden`.
  `scripts/verify-requests.mjs` passed **131/131**.
* Admin hid a seeded campaign flag with a reason (`200`): the campaign became `cancelled`, the flag
  became `hidden`, the organizer received a **Campaign cancelled** notification, and `content_hidden`
  appeared in the audit log. The demo database was then reset and reseeded so the submitted demo is
  clean.
* Donor `/admin` → 307; donor admin APIs → 403; fake flag/campaign ids → 404; request flag → 200
  (duplicate → 409; hide → 200).
* Server stopped after verification; no temporary payloads left in the repository.

## Remaining external checks

* Actual SMS delivery (Dev Outbox only).
* Optional browser screenshot capture for A-01/A-05/A-06/A-07/A-08.
