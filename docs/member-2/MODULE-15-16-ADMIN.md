# Member 2 — Modules 15 and 16: consolidated inventory, reports and oversight (Sprint 2)

**Status:** delivered. The request report and request flag target became active when Member 5's Module 10
request table (migration `011_hospital_requests`) was merged.
**Screens:** A-01 `/admin`, `/admin/banks/[id]`, A-05 `/admin/flags`, A-06 `/admin/audit`,
A-07 `/admin/reports`, A-08 `/admin/settings`, oversight block on `/admin`.
**Migration:** `010_admin_oversight` (`flags`, `settings.compatibility`).
**Tests:** five unit-test files under [`tests/member-2/`](../../tests/member-2/README.md); whole suite
559/559 across 22 files.
**Docs:** [`IMPLEMENTATION-NOTES.md`](IMPLEMENTATION-NOTES.md), [`API.md`](API.md),
[`DATA-MODEL.md`](DATA-MODEL.md), [`USER-MANUAL-ADMIN.md`](USER-MANUAL-ADMIN.md).

## What was delivered

| Card | Delivered |
| --- | --- |
| 15.1 Aggregate inventory across verified banks | `loadConsolidatedInventory` + pure `aggregateInventory` |
| 15.2 A-01 dashboard page | `/admin` with totals, expiring/low-stock badges and empty state |
| 15.3 Bank drill-down | `/admin/banks/[id]`, read-only, linked from every aggregate row and the bank table |
| 15.4 Expiring and low-stock indicators | warning windows from `settings.monitoring`; threshold badge |
| 15.5 Demo data and integration checks | `ensureMember2Demo` seeds both verified banks with mixed stock |
| 16.1 Request report (A-07) | active; reads the Module 10 `requests` table (the `relationExists` guard stays as a safety net) |
| 16.2 Donation activity report | donors, donations, campaign interest and campaign status; donor responses read from `request_responses` |
| 16.3 Flags and content hiding | `flags` table, `POST /api/flags`, admin queue, hide/dismiss, notifications |
| 16.4 Audit log viewer | `/admin/audit` with action/role/text/date filters and paging |
| 16.5 Administrator settings | `/admin/settings` + `POST /api/admin/settings`; matching, monitoring, compatibility, areas |
| 16.6 Oversight queue | three waiting cards on `/admin` (registrations, campaigns, flags) |
| 16.7 Demo data and walkthrough | inventory batches + campaign/organization flags; manual walkthrough in the docs |

## Delivery rules

* A-01 uses exactly the same availability rule as Member 3's B-02: bank **Verified**, batch
  **Approved**, not expired, not archived, and active reservations subtracted. Reserved units are
  never shown as available.
* Expiring and low-stock use the administrator's settings, so A-08 changes affect A-01 immediately.
* The administrator can see every bank's inventory but has **no inventory write route** (8.5).
* A-05 stores the target label on the flag, so the queue remains independent of the target table. One
  open flag per reporter per item; hiding closes every open flag on that content.
* A-08 validates every value and writes all four settings rows in one transaction, then audits
  `settings_updated`.
* Request-dependent code keeps `relationExists("requests")` as a compatibility guard, but the
  Module 10 table is present and the request report/flag/hide paths are active.

## Dependencies

* **Member 3:** `inventory_batches`, `inventory_reservations`; A-01 reuses their availability rule.
* **Member 4:** campaign rows for A-05/A-07; the matching module should read
  `settings.matching` and `settings.compatibility`.
* **Member 5:** supplied the `requests` table and cancel transition; 16.1 and request hiding are active.
* **Member 1:** sessions, guards, audit, notifications, i18n, shell.

## Verify

```powershell
pnpm db:seed
pnpm test
pnpm dev
```

Then follow section 13 of [`IMPLEMENTATION-NOTES.md`](IMPLEMENTATION-NOTES.md).
