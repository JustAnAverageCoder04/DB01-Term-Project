# Member 2 — documentation index

This folder documents Member 2's administrator area: Modules 2 and 8 (Sprint 1) and Modules 15 and 16
(Sprint 2).

## For another LLM continuing this work

**Start with [`MEMBER-2-HANDOFF-FOR-MEMBER-5.md`](MEMBER-2-HANDOFF-FOR-MEMBER-5.md).** It is the self-contained handoff:
exact commits, file inventory, schema, APIs, algorithms, tests, known gaps, and the full Member 5
integration contract for the request-dependent work.

Markdown is used deliberately: headings, tables and fenced code are directly parseable, searchable
and copyable by another model. If a PDF is required for submission, the same file can be rendered
without changing its content.

## Current status

| Item | Status |
|---|---|
| Code commit | `e91dc33` — `feat(admin): complete Member 2 Sprint 2 administration` |
| Handoff introduced | `185df82` — Member 2 implementation handoff and documentation index |
| A-01 inventory dashboard + bank drill-down | Delivered |
| A-05 flags and content hiding | Delivered (campaign, organization **and request** since Module 10) |
| A-06 audit viewer | Delivered |
| A-07 reports | Delivered (request tab active since Module 10) |
| A-08 settings | Delivered |
| Oversight cards (FR-ADM-09) | Delivered |
| Tests | 559/559 pass (22 files) |
| Typecheck / build | clean / 62 pages |
| Member 2 cards | **14/14 done** (16.1 and 16.3 activated by Member 5's Module 10) |

**Update, 5 December 2026:** Member 5's Module 10 added the `requests` table (migration `011_hospital_requests`),
the cancel transition, the hide notification, the `FlagButton` on H-05 and the demo requests. The request
report and request flag/hide paths are now active; see [`../member-5/MODULE-10-HOSPITAL-REQUESTS.md`](../member-5/MODULE-10-HOSPITAL-REQUESTS.md).

## Documents

| Document | Contents |
|---|---|
| [`MEMBER-2-HANDOFF-FOR-MEMBER-5.md`](MEMBER-2-HANDOFF-FOR-MEMBER-5.md) | **Canonical handoff**, including the Member 5 contract |
| [`IMPLEMENTATION-NOTES.md`](IMPLEMENTATION-NOTES.md) | Human implementation narrative, rules and verification |
| [`API.md`](API.md) | API payloads, status codes, audit actions |
| [`DATA-MODEL.md`](DATA-MODEL.md) | Migration 010, `flags`, compatibility, seed data |
| [`USER-MANUAL-ADMIN.md`](USER-MANUAL-ADMIN.md) | Administrator operating manual |
| [`MODULE-15-16-ADMIN.md`](MODULE-15-16-ADMIN.md) | Short Module 15/16 delivery note |

## Verification

```powershell
pnpm db:seed
pnpm test
pnpm typecheck
pnpm build
pnpm dev
```

Test evidence: [`tests/member-2/SPRINT-2-RESULTS.md`](../../tests/member-2/SPRINT-2-RESULTS.md).
Manual cases: [`tests/member-2/SPRINT-2-MANUAL-TEST-CASES.md`](../../tests/member-2/SPRINT-2-MANUAL-TEST-CASES.md).
