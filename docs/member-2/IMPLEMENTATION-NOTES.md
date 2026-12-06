# Member 2 — Implementation notes (Modules 2, 8, 15 and 16)

**Module 2 — administrator verification side:** A-02 `/admin/verifications` (Member 1 baseline;
Member 2 extended the queue)
**Module 8 — basic administrator functionality:** A-03 `/admin/accounts`, A-04 `/admin/campaigns`
**Module 15 — consolidated inventory:** A-01 `/admin` and the read-only bank drill-down
`/admin/banks/[id]`
**Module 16 — reports and oversight:** A-05 `/admin/flags`, A-06 `/admin/audit`,
A-07 `/admin/reports`, A-08 `/admin/settings`, and the oversight block on `/admin`

**APIs:** `POST /api/admin/verify` (baseline, Member 1) · `POST /api/admin/accounts/status` ·
`POST /api/admin/campaigns/decision` · `POST /api/flags` · `POST /api/admin/flags/resolve` ·
`POST /api/admin/settings`
**Requirements touched:** FR-VER-02, FR-VER-04, FR-VER-05, FR-VER-06 · FR-ADM-01, FR-ADM-02,
FR-ADM-03, FR-ADM-04, FR-ADM-05, FR-ADM-06, FR-ADM-07,
FR-ADM-08, FR-ADM-09, FR-ADM-10 · FR-CAM-02 · DR-04 · NFR-SEC-04, NFR-SEC-05 ·
NFR-LOC-01, NFR-LOC-03
**Tests and evidence:** [`tests/member-2/`](../../tests/member-2/README.md) — Sprint 1's 32 unit
tests + five Sprint 2 unit-test files, manual cases and screenshots `07`–`09` (plus new screenshots
for A-01/A-05/A-06/A-07/A-08 when captured).

Member 2's work is the administrator's whole area. Organization registration (2.1/2.2), the
verification lifecycle baseline and the applicant status screen are Member 1's; Member 2 extended the
verification queue (A-02), built A-03/A-04 in Sprint 1, and delivered the consolidated inventory,
flags, audit viewer, reports, settings and oversight in Sprint 2. The request-dependent parts (the
request report and request flags) were written behind a guard and are **active since Member 5's Module 10**
request table was merged.

## 1. Where the code lives

| Piece | File | Purpose |
| --- | --- | --- |
| Rules (pure) | `src/lib/admin/rules.ts` | Account search normalization, account action validation, self/last-admin protection, campaign decision validation, status mapping, badge tone |
| Verification queue | `src/app/admin/verifications/page.tsx` | A-02: pending/all tabs, search, type filter, waiting time, details + documents + history, decision panel |
| Account management | `src/app/admin/accounts/page.tsx` | A-03: search, account/organization rows, status badges, per-row actions |
| Account action panel | `src/components/forms/admin-account-actions.tsx` | Client control for Deactivate / Reactivate |
| Campaign review | `src/app/admin/campaigns/page.tsx` | A-04: Pending Approval queue, campaign details, review panel |
| Campaign review panel | `src/components/forms/campaign-review-panel.tsx` | Client control for Approve / Reject + reason / Return for changes |
| API routes | `src/app/api/admin/accounts/status/route.ts`, `src/app/api/admin/campaigns/decision/route.ts`, `src/app/api/admin/verify/route.ts` | See [`API.md`](API.md) |
| Text | `src/lib/i18n/parts/admin.ts` (Member 2) and the `adminVerify.*` keys in `src/lib/i18n/parts/auth.ts` (Member 1) | English + Urdu, identical keys/placeholders |
| Database | Migration `003_campaigns` in `src/lib/db/migrations.ts` | New `campaigns` table — see [`DATA-MODEL.md`](DATA-MODEL.md) |
| Audit | `src/lib/audit.ts` | `organization_*`, `account_deactivated` / `account_reactivated`, `campaign_approved` / `campaign_rejected` / `campaign_returned` |
| Demo data | `scripts/seed.ts` (`ensureCampaign`) | One Pending Approval campaign for A-04; the pending/rejected organizations for A-02 are Member 1's seed |
| Tests | `tests/member-2/` | `admin.test.ts` (32) plus `inventory`, `settings`, `flags`, `audit`, `reports` tests; manual cases and results |
| **Sprint 2 rules (pure)** | `src/lib/admin/inventory.ts`, `settings.ts`, `flags.ts`, `audit.ts`, `reports.ts` | Aggregation, settings validation, flag validation, audit filters, PKT report range |
| **Sprint 2 data** | `src/lib/admin/inventory-data.ts`, `settings-data.ts`, `flags-data.ts`, `audit-data.ts`, `reports-data.ts`, `db-utils.ts` | SQL, feature guard for Module 10's request table, filtered audit query |
| **Sprint 2 pages** | `src/app/admin/page.tsx` (A-01), `src/app/admin/banks/[id]/page.tsx`, `flags/page.tsx`, `audit/page.tsx`, `reports/page.tsx`, `settings/page.tsx` | The five delivered Sprint 2 screens |
| **Sprint 2 client forms** | `src/components/forms/admin-settings-form.tsx`, `admin-flag-resolve.tsx`, `flag-button.tsx` | Settings editor, admin hide/dismiss panel, user report control |
| **Sprint 2 APIs** | `src/app/api/flags/route.ts`, `src/app/api/admin/flags/resolve/route.ts`, `src/app/api/admin/settings/route.ts` | See [`API.md`](API.md) |
| **Sprint 2 database** | Migration `010_admin_oversight` | `flags` table + default compatibility setting — see [`DATA-MODEL.md`](DATA-MODEL.md) |
| **Sprint 2 demo data** | `scripts/seed.ts` (`ensureMember2Demo`) | Inventory batches for both verified banks and demo flags |

The decisions (which status change is allowed, which campaign state may be reviewed) live in
`src/lib/admin/rules.ts`. That file imports nothing — no database, no React, no `server-only` —
so plain `node` can unit-test it.

## 2. Dependencies

* **Member 1's foundation (used, not edited):** `requireAdmin`, sessions, the same-origin check,
  the database adapter, `recordAudit`, `createNotification`, PKT formatting (`formatDate`,
  `formatDateTime`, `waitingTimeParts`), the design system, the dictionary machinery, the A-02
  baseline and `/api/admin/verify`, and the DR-04 document endpoint.
* **Member 4 (campaigns):** organizers create and submit campaigns (O-01/O-02). A-04 reviews them.
  Member 2 introduced the `campaigns` table in `003_campaigns`; Member 4's migration
  `007_donor_campaign_m4` extends the same table and owns the organizer/donor screens. After an
  approval, the admin decision route calls Member 4's `notifyDonorsOfApproval` (FR-CAM-06).
* **Member 3 (inventory):** A-01 reads Member 3's `inventory_batches` and `inventory_reservations`
  tables, and uses the same "approved, unexpired, minus active holds" rule as B-02. No inventory
  write route is added for the administrator (Module 8.5).
* **Member 5 (requests, Module 10):** the request report and request flags were implemented behind a
  `relationExists("requests")` guard and **are now active**: Member 5 created the request table
  (`011_hospital_requests`); Member 2 never created that schema.
* **Who depends on Member 2:** Member 4's approval effects hang off
  `/api/admin/campaigns/decision`; A-05's `FlagButton` is placed on the donor campaign detail page.
  A-08's `settings.matching` / `compatibility` are the contract Member 4 reads for matching.

## 3. Rules (one place, no copies)

**Account search** (`normalizeQuery`, `matchesAccountQuery`)

* Trim, lower-case and collapse whitespace; an empty query matches every account.
* Searches the account name, email, phone and organization name.
* Phone search is format-insensitive: `+923001110003`, `03001110003` and `3001110003` all find the
  same account. The browser page performs the same normalization in SQL over the last 10 digits.
* Search values are passed to SQL as bound parameters (`$1`), never concatenated into the query.
  The page builds a `contains` pattern from the trimmed text; the pure helper treats regex
  metacharacters literally.

**Account status changes** (`validateAccountAction`, `canChangeAccountStatus`)

* Only `deactivate` and `reactivate` are accepted; a user id is required.
* An administrator cannot change their **own** account (`403`, `self`).
* The **last active administrator** cannot be deactivated (`409`, `last_admin`).
* Repeating the current state is refused (`409`, `already_deactivated` / `already_active`).
* Deactivation updates `users.status` and deletes every session for that user, so the account is
  signed out immediately and refused at login and on its next request.

**Campaign decisions** (`validateCampaignDecision`, `campaignStatusFor`,
`isReviewableCampaignStatus`)

* Decisions are `approve` → `approved`, `reject` → `rejected`, `return` → `draft`
  ("return for changes").
* A reason of at least 3 characters is required to reject or return; approval needs no reason.
* Only a campaign in `pending_approval` may be reviewed; anything else is `409 not_pending`.
* The six SRS 4.2 statuses are unchanged: `draft`, `pending_approval`, `approved`, `rejected`,
  `cancelled`, `completed`.
* `campaignStatusTone` maps a status to the shared badge tones so the label looks the same
  everywhere (IR-02).

## 4. A-02 — verification queue (`/admin/verifications`)

Baseline delivered by Member 1: Pending queue with waiting time and document count, details and
supporting documents, full decision history, Approve / Reject + reason / Suspend / Reinstate, and
the `?tab=all` / `?org=<id>` states.

Member 2's extension:

* **Text search** (`?q=`): organization name, licence number, representative name and official
  e-mail.
* **Organization-type filter** (`?type=hospital|blood_bank|donation_org`), with an **All types**
  default.
* The active tab, search text and type filter are preserved when switching tabs or selecting a
  different organization, so the reviewer does not lose their place.
* The search form is a normal GET form: it works without JavaScript and the filtered queue can be
  bookmarked.

Decisions still go through Member 1's `POST /api/admin/verify`: status + `verification_history` +
audit in one transaction, then `notifyOrganizationDecision` (in-platform notification and SMS).
A rejection or suspension requires a reason; approval and reinstatement do not.

## 5. A-03 — account management (`/admin/accounts`)

* **Search** by name, e-mail, phone or organization name (`?q=`), with **All / Organizations /
  Donors** tabs (`?type=`). The count shows the total matches; the list is capped at 100 rows.
* **Phone search accepts the local Pakistani form.** `0300…` is normalized to the last ten digits
  before matching, so an administrator can type the number the organization gave them.
* Each row shows the account name, role, Active/Deactivated status, e-mail or phone, organization
  name, the organization's verification badge (FR-VER-05) and the join date.
* **Deactivate** sets `users.status = 'deactivated'` and deletes the account's sessions.
  **Reactivate** restores `active`. Both go through one JSON endpoint (section 7 and `API.md`).
* The administrator's own row is marked and has no button; the API also refuses it. The last active
  administrator cannot be deactivated.
* Every change is audited as `account_deactivated` or `account_reactivated` with the previous and
  new status, the target role and the actor.
* A deactivated account is refused at login and by `getSession()`, so an already signed-in session
  stops working on its next request.

## 6. A-04 — campaign review (`/admin/campaigns`)

* The queue lists **Pending Approval** campaigns only, oldest first, with the organizer and the
  waiting time; the queue is capped at 100.
* The details panel shows the title and description in the administrator's current language
  (English or Urdu), the organizer with its **Verified** badge, start/end in PKT, venue, area,
  target blood groups, the description and the campaign status badge.
* **Approve** makes the campaign visible to donors, records the decision and notifies the
  organizer. Member 4's `notifyDonorsOfApproval` then announces it to donors who match the
  campaign (FR-CAM-06).
* **Reject + reason** stores the reason and notifies the organizer.
* **Return for change** stores the reason and sends the campaign back to **Draft**; the organizer
  can edit and resubmit it.
* Only a Pending Approval campaign can be reviewed; a second attempt returns
  `409 not_pending`, and a notification failure never undoes a recorded decision.
* Decisions are audited as `campaign_approved`, `campaign_rejected` or `campaign_returned`.

## 7. Access control

* The administrator layout (`src/app/admin/layout.tsx`) calls `requireAdmin()`; every page also
  calls it for defence in depth.
* Route handlers do not run the layout, so each API re-checks: same-origin → session → role
  `admin`. A wrong role gets `403`; an anonymous request gets `401`; a wrong-origin write gets
  `403`.
* There is no public administrator registration. The only administrator is created by the seed
  script (Member 1).
* The administrator has no inventory write routes: Module 8.5 ("must not arbitrarily modify another
  blood bank's inventory") is satisfied by there being no such endpoint.

## 8. Wireframe match

* **A-02:** Pending registrations with waiting time, a selected organization's details, its
  documents, its decision history and the Approve / Reject / Suspend / Reinstate controls. The
  Member 2 additions (search box, type filter) sit in the page header and do not move the wireframe
  structure.
* **A-03:** "Accounts", the search field, the "Donor/org · Status" row and the Deactivate /
  Reactivate actions. Role, organization and verification badges were added because the SRS and
  FR-VER-05 require them.
* **A-04:** "Pending campaigns", the campaign details block and the Approve / Reject + reason /
  Return for change actions. The campaign status badge and waiting time were added for the same
  reason.

Both languages are complete: every new label is in `src/lib/i18n/parts/admin.ts` in English and
Urdu, and the pages use logical Tailwind classes so the Urdu layout mirrors (NFR-LOC-03).

## 9. Data and migrations

`003_campaigns` adds the `campaigns` table used by A-04. It is additive and was coordinated with
Member 4, who later extended it in `007_donor_campaign_m4`. `users`, `organizations`,
`organization_documents`, `verification_history`, `audit_log`, `notifications` and `settings` are
read as they are. Full column list, constraints and indexes: [`DATA-MODEL.md`](DATA-MODEL.md).

## 10. Audit and notifications

| Action | Written by | Entity |
| --- | --- | --- |
| `organization_approved` / `rejected` / `suspended` / `reinstated` | `/api/admin/verify` (A-02) | organization |
| `account_deactivated` / `account_reactivated` | `/api/admin/accounts/status` (A-03) | user |
| `campaign_approved` / `campaign_rejected` / `campaign_returned` | `/api/admin/campaigns/decision` (A-04) | campaign |

* A-02 decisions use `notifyOrganizationDecision`: an in-platform notification in both languages
  plus an SMS to the organization's official phone (Dev Outbox when no provider is configured).
* A-04 decisions write a bilingual in-platform notification for every active user of the organizer
  organization, linked to `/organizer/campaigns`. On approval, Member 4's donor notification runs
  afterwards.
* The audit entries are written by every module; the A-06 viewer (`/admin/audit`) now displays them
  with action/role/text/date filters and pagination.

## 11. Tests and evidence

| Activity | Command | Result |
| --- | --- | --- |
| Member 2 unit tests | `pnpm test` (auto-discovered) | Sprint 1's 32 plus five Sprint 2 files (`inventory`, `settings`, `flags`, `audit`, `reports`) |
| Whole suite | `pnpm test` | **559 / 559 pass** across 22 files |
| Manual cases | [`MANUAL-TEST-CASES.md`](../../tests/member-2/MANUAL-TEST-CASES.md) and [`SPRINT-2-MANUAL-TEST-CASES.md`](../../tests/member-2/SPRINT-2-MANUAL-TEST-CASES.md) | Sprint 1: 16/16; Sprint 2 HTTP/browser cases in `tests/member-2/`; request integration in `scripts/verify-requests.mjs` (131/131) |
| Type check / build | `pnpm typecheck`, `pnpm build` | clean; 62 pages |

The 32 Sprint 1 tests cover account search and normalization, account-action validation, the
self/last-admin rules, campaign decision validation, status mapping, reviewable states and the type
guards. The five Sprint 2 files cover inventory aggregation, settings validation, flag rules, audit
filters and PKT report ranges. The database-backed flows were verified against the running app; the
evidence and reproduction steps are in [`tests/member-2/TEST-RESULTS.md`](../../tests/member-2/TEST-RESULTS.md)
and [`tests/member-2/SPRINT-2-RESULTS.md`](../../tests/member-2/SPRINT-2-RESULTS.md).

## 12. Sprint 2 delivery — Modules 15 and 16

### 12.1 A-01 consolidated inventory (15.1–15.4)

* One SQL pass over approved, unexpired, non-archived batches of verified banks, with active
  reservations subtracted and aggregated by blood group + component (`inventory.ts` pure totals) and
  by bank (`summarizeBanks`).
* Expiring units use the **administrator's** `monitoring.expiry_warning_days` (A-08), so changing a
  window immediately changes the dashboard; low stock uses
  `monitoring.default_low_stock_threshold`.
* The bank table and the group/component bank list link to `/admin/banks/[id]`, which shows the
  bank's area, address, phone, totals and every batch (units, reserved, available, testing status,
  expiry). The page has no write control (Module 8.5).
* Empty database / no approved stock shows the standard empty state.

### 12.2 A-05 flags and content hiding (16.3)

* Any signed-in user can report a **campaign**, an **organization** or a
  **request** through `POST /api/flags`; the label is stored on the flag, so the queue does not join
  another module's table.
* One open report per user per item is enforced by a partial unique index; duplicate reports return
  `409 already_flagged`.
* The admin queue shows the item, type, reason, reporter and age. **Hide/cancel** requires a reason:
  a campaign is cancelled, an organization is suspended (with a `verification_history` row), the
  affected organization is notified, and every open flag on that content is closed. **Dismiss**
  closes only the report. Hiding a request cancels it (Module 10): `cancelled_at`, `cancel_reason`, a history row, and the hospital is notified by `notifyRequestHidden`.
* Audit: `flag_created`, `flag_resolved` + `content_hidden`, or `flag_dismissed`.
* The report control (`FlagButton`) is placed on the donor campaign detail page for the campaign and
  its organizer; H-05 uses the same component for a request (done in Module 10).

### 12.3 A-06 audit viewer (16.4)

`/admin/audit` reads `audit_log` with `count(*) OVER ()` paging (50 per page), filters by action,
role, free text (user, action, entity, details) and a PKT date range. Each row shows time, actor and
role, translated action, details and IP. Actions are translated through
`admin.audit.action.<action>` with a readable fallback.

### 12.4 A-07 reports (16.1/16.2)

`/admin/reports` has a PKT date range (default last 30 days) and three tabs:

* **Requests** — reads the Module 10 `requests` table (the `relationExists` guard is only a fallback for an unmigrated database). It reports created,
  fulfilled, average hours to fulfil, by status/urgency/hospital.
* **Donation activity** — registered donors total/by group (excluding deleted accounts), donations in
  range, campaigns by status and campaign interest. Donor responses (Module 13) are shown when the
  responses table exists; otherwise the page says so.
* **Inventory** — batches, units, expiring units, low-stock rows and batches by status, reusing the
  A-01 availability rules.
* Aggregate only; no donor names or phone numbers are selected or rendered.

### 12.5 A-08 settings (16.5)

`/admin/settings` edits four `settings` rows in one transaction:

* `matching` — distances, 60/40 weights, recency cap, notification interval, escalation timings,
  distance extension, reservation hold;
* `monitoring` — default low-stock threshold, four expiry windows, alert repeat, evaluation interval;
* `compatibility` — the donor→recipient matrix for whole blood/red cells, with the same-group rule
  for platelets/plasma;
* `karachi_areas` — English/Urdu names and coordinates.

Validation rejects out-of-range values, weights that do not total 1.00, duplicate/empty areas, bad
coordinates and an incomplete compatibility matrix. The save stamps `updated_by`/`updated_at` and
writes `settings_updated`.

### 12.6 Oversight (16.6) and demo data (15.5/16.7)

* `/admin` starts with three **Waiting for you** cards (pending registrations, pending campaigns,
  open flags) showing counts, the oldest waiting time and links to A-02/A-04/A-05.
* `ensureMember2Demo` seeds approved/awaiting batches for both verified demo banks (including
  expiring and low-stock rows) and demo campaign/organization flags. It is check-then-insert, so
  `pnpm db:seed` remains safe to run twice.

### 12.7 Known limits

* Request report and request flags are **active** (Module 10 merged); the request table is owned by Member 5.
* Donor-response figures in the donation report wait for Module 13.
* The compatibility matrix is stored and validated; Member 4's matching must read it for the values
  to affect matching.
* Consolidated low stock uses the global default threshold; per-bank B-05 thresholds remain
  per-bank.
* Lists are capped (100 accounts, 100 flags, 50 audit rows per page); the counts show the full set
  where applicable.
* The administrator inventory view is intentionally read-only.

## 13. How to verify

```powershell
pnpm db:seed      # applies 010_admin_oversight, inventory batches and demo flags
pnpm test         # 559 tests
pnpm dev          # http://localhost:3000, administrator: admin@wasl.pk / WaslAdmin#2026
```

Then:

1. `/admin` — check the oversight counts, consolidated totals, expiring/low-stock badges and bank
   drill-down (read-only).
2. `/admin/verifications` — pending/all tabs; search `Jinnah`, type `Hospital`; open the document;
   reject with a reason, then approve another registration.
3. `/admin/accounts` — search `Ali`, `Aga`, then `03009876543`; deactivate the donor and check that
   its login is refused; reactivate it. Check that your own row has no button.
4. `/admin/campaigns` — open the seeded campaign; reject with an empty reason (refused), then with
   a reason; re-seed (`pnpm db:reset` + `pnpm db:seed`) to test Return and Approve.
5. `/admin/flags` — open the seeded reports, dismiss one and hide another; check the organizer
   notification.
6. `/admin/audit` — filter the new flag/settings actions; check PKT times and paging.
7. `/admin/reports` — change the date range and switch all tabs; the request tab shows the real request counts.
8. `/admin/settings` — change a value, save; confirm the audit row and the A-01 thresholds.
9. Switch to اردو and repeat one check on each screen; the layout must mirror.

The exact API payloads and status codes are in [`API.md`](API.md); the end-user steps are in
[`USER-MANUAL-ADMIN.md`](USER-MANUAL-ADMIN.md).
