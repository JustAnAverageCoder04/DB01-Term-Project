# Member 2 — Sprint 2 manual test cases (Modules 15 + 16)

Manual/end-to-end checks for the administrator dashboard, flags, audit viewer, reports and settings.
Automated coverage for the pure rules is in `inventory.test.ts`, `settings.test.ts`, `flags.test.ts`,
`audit.test.ts` and `reports.test.ts`.

**Environment:** Windows · Node 24 · pnpm · Next.js 15.5 · embedded PostgreSQL 16 (PGlite)
**Admin:** `admin@wasl.pk` / `WaslAdmin#2026` · **Donor:** `+923009876543` / `WaslDemo#2026`

## How to reproduce

```powershell
pnpm db:seed      # applies 010_admin_oversight + 011_hospital_requests; seeds inventory, requests and demo flags
pnpm dev          # leave running
pnpm test         # 559 tests
```

## A. Consolidated inventory (15.1–15.4)

| ID | Steps | Expected | Status |
| --- | --- | --- | --- |
| TC-M2-S2-001 | Open `/admin`. | **Waiting for you** cards show pending registrations, campaigns and open flags; consolidated inventory lists both demo banks' approved stock. | Pass (HTTP) |
| TC-M2-S2-002 | Compare the `O-` red cells total with the batches of both banks. | 40 units from Karachi Blood Bank + the second bank's rows, reservations subtracted. | Pass (seed data) |
| TC-M2-S2-003 | Open a **banks** count / **View** on a bank. | `/admin/banks/[id]` shows area, address, phone, every batch and totals; no edit control. | Pass (HTTP) |
| TC-M2-S2-004 | Check the `B+` platelets row. | 4 units, **Low stock** and **Expiring** badges (1-day expiry, 2-day window). | Pass (seed data) |
| TC-M2-S2-005 | Deactivate/approve nothing; try a non-admin visit to `/admin`. | Non-admin is redirected to their own area (307). | Pass (HTTP) |

## B. Flags and content hiding (16.3)

| ID | Steps | Expected | Status |
| --- | --- | --- | --- |
| TC-M2-S2-006 | As the donor, open a campaign and press **Report**. | Reason box opens; a 3–500 character reason is required. | Pass (component) |
| TC-M2-S2-007 | Submit a reason. | `POST /api/flags` returns 200; the report appears on `/admin/flags` with label, reason, reporter and age. | Pass (HTTP) |
| TC-M2-S2-008 | Submit the same report again. | 409 `already_flagged`. | Pass (HTTP) |
| TC-M2-S2-009 | As admin, press **Dismiss**. | 200; the report leaves the queue; no content changed; `flag_dismissed` audited. | Pass (HTTP) |
| TC-M2-S2-010 | Press **Hide/cancel** with an empty reason; then with a reason. | 400 for empty; 200 with a reason: campaign cancelled / organization suspended, organizer notified, `flag_resolved` + `content_hidden` audited. | Pass (HTTP) |
| TC-M2-S2-011 | As the hospital user, open an active H-05 request and press **Report**; submit a reason. | 200; the request appears on `/admin/flags` with its request number; duplicate report → 409 `already_flagged`; unknown request → 404. | Pass (verify-requests) |
| TC-M2-S2-025 | On A-05, hide the flagged request with a reason. | 200; request becomes `cancelled` with `cancel_reason`; H-05 history shows the status change; hospital notification sent; `flag_resolved` + `content_hidden` audited. | Pass (verify-requests) |

## C. Audit log (16.4)

| ID | Steps | Expected | Status |
| --- | --- | --- | --- |
| TC-M2-S2-012 | Open `/admin/audit`. | Newest first; time in PKT; actor + role; translated action; details; IP. | Pass (HTTP) |
| TC-M2-S2-013 | Filter by action `settings_updated`, role `admin`, and free text. | Only matching rows; count and paging update. | Pass (HTTP) |
| TC-M2-S2-014 | Filter a date range with no entries. | Empty state, no error. | Pass (HTTP) |

## D. Reports (16.1/16.2)

| ID | Steps | Expected | Status |
| --- | --- | --- | --- |
| TC-M2-S2-015 | `/admin/reports?tab=donations`, apply a date range. | Donors total/by group, donations in range, campaign interest and campaign statuses. No names/phones. | Pass (HTTP) |
| TC-M2-S2-016 | `/admin/reports?tab=inventory`. | Batch/unit totals, expiring units, low-stock rows and status counts. | Pass (HTTP) |
| TC-M2-S2-017 | `/admin/reports?tab=requests`. | Real request totals: created, fulfilled, average hours, by status/urgency/hospital. No donor/patient details. | Pass (verify-requests) |
| TC-M2-S2-018 | Reverse the dates. | Rejected range (page falls back to the default 30 days). | Pass (unit + page) |

## E. Settings (16.5)

| ID | Steps | Expected | Status |
| --- | --- | --- | --- |
| TC-M2-S2-019 | `/admin/settings`, change a distance/window, save. | 200; page reloads with the new value; `settings_updated` audit row. | Pass (HTTP) |
| TC-M2-S2-020 | Save weights 0.9/0.4. | 400 with `matching.weights`. | Pass (HTTP) |
| TC-M2-S2-021 | Remove an area / duplicate an English name / send a bad coordinate. | 400 with the area field errors. | Pass (unit) |
| TC-M2-S2-022 | Change the platelet expiry window to 30 and reload `/admin`. | An extra platelet row now counts as expiring (A-01 reads the same setting). | Browser |

## F. Oversight and access (16.6)

| ID | Steps | Expected | Status |
| --- | --- | --- | --- |
| TC-M2-S2-023 | Compare the three **Waiting for you** counts with the queues. | Counts match `/admin/verifications`, `/admin/campaigns` and `/admin/flags`; oldest waiting time shown. | Browser |
| TC-M2-S2-024 | As a donor, POST `/api/admin/settings` and `/api/admin/flags/resolve`. | 403 for both; `/admin` redirects (307). | Pass (HTTP) |

## Not covered here

* Actual SMS delivery (Dev Outbox only; no provider configured).
* Optional visual screenshots for the A-01/A-05/A-06/A-07/A-08 pages.
* Request flag/hide automated coverage lives in `scripts/verify-requests.mjs` (131/131), not in this manual file.
