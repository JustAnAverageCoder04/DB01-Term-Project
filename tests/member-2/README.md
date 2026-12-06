# Member 2 — tests (Modules 2, 8, 15 and 16)

**Owner:** Member 2 · **Modules:** 2 (Organization Registration & Verification) + 8 (Basic
Administrator Functionality) + 15 (Consolidated Inventory Dashboard) + 16 (Administrator Reports
and Oversight)

**Delivered:** A-02 verification queue extensions; A-03 account management; A-04 campaign review;
A-01 consolidated inventory and bank drill-down; A-05 flags/content hiding; A-06 audit viewer;
A-07 reports; A-08 settings; the oversight block. Request reporting, flagging and hiding are active
after Member 5's Module 10 merge.

## Contents

| File | Purpose |
| --- | --- |
| `admin.test.ts` | 32 Sprint 1 tests: account search/status changes, campaign decisions, type guards |
| `inventory.test.ts` | Module 15: aggregation, expiring windows, low stock, bank summaries |
| `settings.test.ts` | A-08: ranges, weights total, areas, compatibility matrix, expiry windows |
| `flags.test.ts` | A-05: flag validation, hide/dismiss rules, entity/action guards |
| `audit.test.ts` | A-06: filter normalization, paging links, action labels |
| `reports.test.ts` | A-07: PKT range handling, default window, tab validation |
| `MANUAL-TEST-CASES.md` | Sprint 1's 16 browser/administrator cases |
| `SPRINT-2-MANUAL-TEST-CASES.md` | Sprint 2 cases for A-01/A-05/A-06/A-07/A-08 and oversight |
| `TEST-RESULTS.md` | Sprint 1 execution summary |
| `SPRINT-2-RESULTS.md` | Sprint 2 execution summary (559/559, 62-page build, request integration) |
| `results/` | Captured output |

## Run

```powershell
pnpm test                            # whole suite (all Member 2 files auto-discovered)
node tests/member-2/inventory.test.ts
node tests/member-2/settings.test.ts
node tests/member-2/flags.test.ts
node tests/member-2/audit.test.ts
node tests/member-2/reports.test.ts
```

`pnpm test` discovers every `*.test.ts` under `tests/` automatically. The pure rules are unit
tested; the database-backed admin flows were verified against the running app and the production
build. Member 1 owns `tests/member-1/`; do not edit other members' tests.
