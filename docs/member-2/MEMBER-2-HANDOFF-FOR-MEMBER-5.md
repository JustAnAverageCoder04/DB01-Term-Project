# Member 2 Sprint 2 — complete implementation handoff for another LLM

> **Resolved — 4 December 2026.** Every Member 5 obligation in section 12 is done: migration `011_hospital_requests`
> creates `requests`; `resolveFlag` cancels a hidden request; `/api/admin/flags/resolve` calls `notifyRequestHidden`;
> H-05 has `FlagButton`; demo requests are seeded by `ensureMember5Demo`; request report/flag/hide checks are in
> `scripts/verify-requests.mjs`. Member 2 is **14/14**. See [`../member-5/MODULE-10-HOSPITAL-REQUESTS.md`](../member-5/MODULE-10-HOSPITAL-REQUESTS.md).
> The text below is kept as written for the record.


**Repository:** `C:\Users\pc\wasl-swe-project`
**Branch:** `main`
**Code commit:** `e91dc33` — `feat(admin): complete Member 2 Sprint 2 administration`
**Code parent:** `4bbb40f` — `docs: add Member 2 documentation folder and README link`
**Handoff introduced in:** `185df82` — Member 2 implementation handoff and documentation index
**Working tree:** clean at `185df82` before this documentation audit.
**Code change size:** 48 files changed, +4,777 / -360.
**Prepared:** 2 December 2026.
**Primary audience:** another maintainer continuing the Wasl project, especially the Member 5 / Module 10 request work.


---

## 0. Start here — the shortest useful summary

Member 2's Sprint 2 work is **committed and verified**. It adds:

* **A-01** consolidated administrator inventory dashboard at `/admin`, plus a read-only bank drill-down at `/admin/banks/[id]`.
* **A-05** user flags and content hiding at `/admin/flags`, with public report buttons on the donor campaign page.
* **A-06** audit-log viewer at `/admin/audit`.
* **A-07** reports at `/admin/reports` (requests, donation activity, inventory).
* **A-08** administrator settings at `/admin/settings`.
* **FR-ADM-09** oversight block on `/admin`.
* Migration `010_admin_oversight` (`flags` table + default `settings.compatibility`).
* Demo inventory/flags in `scripts/seed.ts`.
* Five new Member 2 test files; the whole suite is **559/559 pass** (22 files).
* `pnpm typecheck` clean and `pnpm build` successful (**62 pages**).

**What is not complete:** nothing in Member 2's scope. The request report and request flag/hide paths
are active after Member 5's Module 10 merge; `scripts/verify-requests.mjs` passes **131/131**, including
the Member 2 integration checks.

The current status is **14 of 14 Member 2 Sprint 2 cards done**:

| Card | Status |
|---|---|
| 16.1 Request report | Done — A-07 reads the `requests` table |
| 16.2 Donation report | Done |
| 16.3 Flags and content hiding | Done — campaign, organization and request targets |
| 16.4 Audit viewer | Done |
| 16.5 Settings | Done |
| 16.6 Oversight | Done |
| 16.7 Demo/walkthrough | Done |
| 15.1–15.5 Inventory | Done |

Section 12 is retained below as the completed integration record and the original Member 5 contract.

---

## 1. How to use this document

Read in this order depending on your task:

| Task | Read |
|---|---|
| Understand what was built | sections 2–10 |
| Review the code | sections 3, 6, 7, 8 |
| Continue as a maintainer/LLM | sections 11, 13 |
| Finish the request-dependent work as Member 5 | sections 12 and 13 |
| Verify the work | section 10 |
| Know exactly what changed | section 3, `git diff 4bbb40f..e91dc33`, and `git show 185df82` |

Useful commands:

```powershell
git show --stat e91dc33
git diff 4bbb40f..e91dc33
git show e91dc33 -- src/lib/db/migrations.ts
git grep -n "request_module_unavailable"
git grep -n "relationExists(\"requests\")"
```

The code working tree was clean at `e91dc33`. This handoff and the documentation index were added in
`185df82`; this audit may leave documentation corrections uncommitted. All paths below are relative
to the repository root.

---

## 2. Scope, actors and design constraints

### 2.1 Scope delivered

Member 2 owns the administrator area:

* **Module 15** — consolidated inventory dashboard, bank drill-down, expiring/low-stock indicators, demo data.
* **Module 16** — reports, flags/content hiding, audit viewer, administrator-maintained settings, oversight queue.

### 2.2 Actors

| Actor | Capability |
|---|---|
| Administrator (`admin@wasl.pk`) | All admin screens; hide/dismiss flags; edit settings; view audit; reports |
| Signed-in donor/organizer/hospital user | `POST /api/flags` for a campaign, organization or (later) request |
| Blood bank | Owns inventory batches; administrator view is read-only |
| Member 5 / hospital | Owns `requests` (Module 10), request statuses, cancel transition |

### 2.3 Constraints that shaped the implementation

* **Do not create the `requests` table** in Member 2 code. Module 10 owns it.
* Use the **same availability rule** as Member 3's B-02: verified bank, approved batch, not expired, not archived, minus active reservations.
* Administrator inventory is **read-only** (Module 8.5).
* APIs follow the repository convention: same-origin -> session -> role -> validation -> transaction -> audit -> notification.
* Migrations are additive and applied migrations are never edited.
* All new UI text exists in **English and Urdu** with identical keys/placeholders.
* Reports are **aggregate-only**; no donor names or phone numbers.
* Notification side effects must not undo a committed admin decision.

---

## 3. Exact change inventory

### 3.1 New files (26 in the code commit)

The counts in sections 3.1 and 3.2 describe the code commit `e91dc33`. This handoff and
`docs/member-2/README.md` were added in the later docs commit `185df82`, so they are not part of the
26 code files or the 48-file code change size.

| File | Purpose |
|---|---|
| `docs/member-2/MODULE-15-16-ADMIN.md` | Short module delivery note |
| `src/app/admin/banks/[id]/page.tsx` | Read-only bank inventory drill-down |
| `src/app/api/flags/route.ts` | Any signed-in user creates a flag |
| `src/app/api/admin/flags/resolve/route.ts` | Admin hides/cancels or dismisses a flag |
| `src/app/api/admin/settings/route.ts` | Admin saves A-08 settings |
| `src/components/forms/admin-flag-resolve.tsx` | Hide/dismiss client panel |
| `src/components/forms/admin-settings-form.tsx` | Full settings editor (matching, monitoring, compatibility, areas) |
| `src/components/forms/flag-button.tsx` | Reusable "Report" control |
| `src/lib/admin/inventory.ts` | Pure inventory aggregation and bank summaries |
| `src/lib/admin/inventory-data.ts` | SQL for A-01 and bank drill-down |
| `src/lib/admin/settings.ts` | Settings constants, defaults, validation |
| `src/lib/admin/settings-data.ts` | Load/save settings rows |
| `src/lib/admin/flags.ts` | Flag controlled values, validation, helpers |
| `src/lib/admin/flags-data.ts` | Create/list/resolve flags |
| `src/lib/admin/audit.ts` | Audit filter normalization, paging, labels |
| `src/lib/admin/audit-data.ts` | Filtered audit query |
| `src/lib/admin/reports.ts` | PKT report range and tab guards |
| `src/lib/admin/reports-data.ts` | Donation/inventory/request report queries |
| `src/lib/admin/db-utils.ts` | `relationExists(name)` feature guard |
| `tests/member-2/inventory.test.ts` | Aggregation, expiry, low stock, banks |
| `tests/member-2/settings.test.ts` | Settings ranges, areas, compatibility |
| `tests/member-2/flags.test.ts` | Flag validation and transitions |
| `tests/member-2/audit.test.ts` | Audit filters, paging, labels |
| `tests/member-2/reports.test.ts` | PKT range and tabs |
| `tests/member-2/SPRINT-2-MANUAL-TEST-CASES.md` | Manual/HTTP cases |
| `tests/member-2/SPRINT-2-RESULTS.md` | Execution evidence |

### 3.2 Modified files (22)

| File | Change |
|---|---|
| `src/lib/db/migrations.ts` | Added `010_admin_oversight` |
| `src/lib/audit.ts` | Added flag/settings audit actions |
| `src/lib/i18n/parts/admin.ts` | All new labels in EN + UR |
| `src/app/admin/page.tsx` | A-01 dashboard + oversight + bank table |
| `src/app/admin/flags/page.tsx` | A-05 queue |
| `src/app/admin/audit/page.tsx` | A-06 viewer |
| `src/app/admin/reports/page.tsx` | A-07 tabs and range |
| `src/app/admin/settings/page.tsx` | A-08 page shell |
| `src/app/donor/campaigns/[id]/page.tsx` | Added campaign + organizer `FlagButton`s |
| `scripts/seed.ts` | `ensureMember2Demo` inventory/flags |
| `tests/member-2/README.md` | Sprint 2 test index |
| `README.md`, `docs/GETTING-STARTED.md`, `docs/USER-MANUAL.md` | User-facing updates |
| `docs/WIREFRAMES.md` | A-01/A-05/A-06/A-07/A-08 delivered; counts |
| `docs/TRACEABILITY.md` | FR-ADM-03..10 statuses |
| `docs/TRACEABILITY-SPRINT-2.md` | Modules 15/16 rows + snapshot |
| `docs/SPRINT-2-BACKLOG.md` | Member 2: 14 done |
| `docs/member-2/IMPLEMENTATION-NOTES.md` | Full Sprint 2 implementation notes |
| `docs/member-2/API.md` | New endpoints and audit actions |
| `docs/member-2/DATA-MODEL.md` | `flags`, compatibility, demo data |
| `docs/member-2/USER-MANUAL-ADMIN.md` | Admin operating manual |

### 3.3 Shared files that other members must know about

| File | Why it matters |
|---|---|
| `src/lib/db/migrations.ts` | New migration `010_admin_oversight`; latest migration at this commit |
| `src/lib/audit.ts` | New audit action union values; appending is safe, renaming is not |
| `src/lib/i18n/parts/admin.ts` | Large EN/UR block; parity test enforces both |
| `scripts/seed.ts` | `ensureMember2Demo` runs after `ensureMember4Demo`; idempotent |
| `src/app/donor/campaigns/[id]/page.tsx` | Member 4's page now imports Member 2's `FlagButton` |
| `docs/*` | Sprint 2 statuses/counts updated; reconcile at merge |

### 3.4 Route map added

```text
/admin                      A-01 dashboard + oversight
/admin/banks/[id]           read-only bank drill-down
/admin/flags                A-05 queue
/admin/audit                A-06 viewer
/admin/reports              A-07 tabs
/admin/settings             A-08 editor
/api/flags                  POST: signed-in user creates a flag
/api/admin/flags/resolve    POST: admin hide/dismiss
/api/admin/settings         POST: admin saves settings
```

---

## 4. Database changes

### 4.1 Migration `010_admin_oversight`

File: `src/lib/db/migrations.ts`, appended after `009_request_notifications`.

```sql
-- M16.3 / A-05: any signed-in user can report a request, campaign or organization.
-- entity_id is TEXT because the request table (Module 10) does not exist yet; the
-- label is stored with the flag so the administrator queue does not depend on it.
CREATE TABLE IF NOT EXISTS flags (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id  UUID REFERENCES users (id) ON DELETE SET NULL,
  entity_type       TEXT NOT NULL CHECK (entity_type IN ('request', 'campaign', 'organization')),
  entity_id         TEXT NOT NULL,
  entity_label      TEXT NOT NULL,
  reason            TEXT NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 500),
  status            TEXT NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'hidden', 'dismissed')),
  reviewed_by       UUID REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at       TIMESTAMPTZ,
  resolution_reason TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_flags_status ON flags (status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_flags_entity ON flags (entity_type, entity_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_flags_open_reporter
  ON flags (reporter_user_id, entity_type, entity_id)
  WHERE status = 'open';

INSERT INTO settings (key, value) VALUES ('compatibility', '{
  "donor_to_recipient": {
    "O-":  ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+":  ["O+", "A+", "B+", "AB+"],
    "A-":  ["A-", "A+", "AB-", "AB+"],
    "A+":  ["A+", "AB+"],
    "B-":  ["B-", "B+", "AB-", "AB+"],
    "B+":  ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"]
  },
  "same_group_components": ["Platelets", "Plasma"]
}'::jsonb)
ON CONFLICT (key) DO NOTHING;
```

The migration comment above reflects the pre-Module-10 state. Member 5's migration
`011_hospital_requests` now creates the `requests` table; the text key remains in use.

### 4.2 Why `entity_id` is text

`entity_id` was deliberately kept as TEXT so the flag queue does not require a foreign key to a
module it does not own. At migration time the `requests` table belonged to Module 10; storing the
target id and label in the flag keeps A-05 working for campaigns, organizations and requests without
another flag migration. The request table now exists (`011_hospital_requests`), and the request paths
use the same text key.

### 4.3 `flags` semantics

| Field/value | Meaning |
|---|---|
| `entity_type` | `request`, `campaign`, `organization` |
| `status = open` | waiting in the admin queue |
| `status = hidden` | admin hid/cancelled the content |
| `status = dismissed` | admin dismissed the report; content unchanged |
| `reporter_user_id` | nullable because a deleted user must not delete the audit/history |
| unique open index | one open report per user per item; allows history after resolution |
| `resolution_reason` | hide reason or dismiss note |

### 4.4 Default compatibility setting

The matrix is the standard ABO/Rh donor-to-recipient table for whole blood and red cells.
`same_group_components` says platelets and plasma require the same group (SRS 4.2 / Module 13.2).
The row is inserted with `ON CONFLICT (key) DO NOTHING`, so an existing administrator value is never
overwritten.

### 4.5 Tables read by the new code

| Table | Used by | Notes |
|---|---|---|
| `organizations` | A-01/A-05/A-07 | bank type/verification; hospital name; organizer name |
| `users` | flags queue reporter; notifications | active organizer users |
| `inventory_batches` | A-01/A-07 | A-01: approved, unexpired, unarchived; A-07 inventory: all non-archived |
| `inventory_reservations` | A-01 | active and `hold_until > now()` |
| `settings` | A-01/A-08 | matching, monitoring, karachi_areas, compatibility |
| `audit_log` | A-06 | existing audit table |
| `campaigns` | A-05/A-07 | flag target; cancellation |
| `verification_history` | A-05 | organization suspension entry |
| `donors`, `donation_history`, `campaign_interests` | A-07 donation report | aggregate only |
| `request_responses` | A-07 donation report | present from migration `012_donor_matching` |
| `requests` | A-07 / request flags | present from migration `011_hospital_requests`; request paths active |

### 4.6 Migration rules for the next member

* Do **not** edit `001`–`010`; they are applied in `schema_migrations`.
* The next migration must be **`011_...`** (or the next free number after merging other branches).
* If Member 5 already has a `010_...requests` migration on their branch, one branch must renumber
  before merge. Never have two different migrations with the same `id`.
* Member 2's `010_admin_oversight` is committed and must not be renamed after it has been applied
  in a shared database. Coordinate at merge; in a fresh clone, renumbering is safe only if no
  environment has applied it.

---

## 5. Pure rules and algorithms

### 5.1 A-01 inventory aggregation (`src/lib/admin/inventory.ts`)

Types:

```ts
type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";
type BloodComponent = "Whole blood" | "Red blood cells" | "Platelets" | "Plasma";

interface InventoryRow {
  bankId: string;
  bankName: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  available: number;       // already net of active reservations
  expiresAt: string;       // ISO
  updatedAt: string;       // ISO
}
```

`aggregateInventory(rows, { warningDays, lowStockThreshold, now })`:

* skips rows with `available <= 0`;
* groups by `bloodGroup + component`;
* `available` is the sum across banks;
* `banks` is the set of bank ids contributing;
* `expiring` is the sum of units whose `expiresAt` is still in the future and no more than that
  component's warning window away (`expiresAt > now` and `expiresAt - now <= warningDays`);
  already-expired rows are filtered by SQL;
* `lowStock = available <= lowStockThreshold`;
* sorts by the SRS blood-group order and then component order.

`summarizeBanks(rows, options)`:

* one summary per bank;
* `available` is the sum of available units at that bank;
* sorted by available quantity descending, then bank name ascending.

`isLowStock(available, threshold)` is inclusive and returns false for non-finite input.

### 5.2 A-01 SQL (`src/lib/admin/inventory-data.ts`)

```sql
SELECT b.organization_id AS bank_id,
       o.name AS bank_name,
       b.blood_group,
       b.component,
       b.units,
       b.expires_at,
       b.updated_at,
       COALESCE(r.reserved_units, 0) AS reserved_units
  FROM inventory_batches b
  JOIN organizations o ON o.id = b.organization_id
  LEFT JOIN (
    SELECT batch_id, SUM(units) AS reserved_units
      FROM inventory_reservations
     WHERE status = 'active' AND hold_until > now()
     GROUP BY batch_id
  ) r ON r.batch_id = b.id
 WHERE o.type = 'blood_bank'
   AND o.verification_status = 'verified'
   AND b.status = 'approved'
   AND b.archived_at IS NULL
   AND b.expires_at > now()
```

`toInventoryRow` computes:

```ts
available = Math.max(Number(row.units) - Number(row.reserved_units ?? 0), 0)
```

`loadConsolidatedInventory(now)`:

* calls `loadAdminSettings()`;
* reads the warning windows and default low-stock threshold from `settings.monitoring`;
* returns `{ totals, banks, lowStockThreshold, warningDays, lastUpdated }`.

`loadBankInventory(bankId)`:

* returns the bank's name/area/address/phone plus **all non-archived** batches, including
  awaiting/rejected, for an honest read-only drill-down;
* returns `null` when the bank does not exist or is not a verified blood bank.

`loadOversight()` returns:

```ts
{
  registrations: { count: number; oldest: string | null };
  campaigns: { count: number; oldest: string | null };
  flags: { count: number; oldest: string | null };
  pendingRequests: null; // Module 10, deliberately null
}
```

### 5.3 A-08 settings defaults (`src/lib/admin/settings.ts`)

`DEFAULT_MATCHING`:

| Field | Default |
|---|---:|
| `critical_distance_km` | 30 |
| `urgent_distance_km` | 15 |
| `campaign_notice_distance_km` | 15 |
| `proximity_weight` | 0.6 |
| `recency_weight` | 0.4 |
| `recency_cap_days` | 180 |
| `minimum_notification_interval_days` | 90 |
| `urgent_escalation_after_hours` | 2 |
| `urgent_escalation_batch` | 50 |
| `critical_escalation_after_minutes` | 30 |
| `critical_distance_extension_km` | 10 |
| `reservation_hold_hours` | 6 |

`DEFAULT_MONITORING`:

| Field | Default |
|---|---:|
| `default_low_stock_threshold` | 5 |
| `Platelets` warning | 2 days |
| `Whole blood` warning | 7 days |
| `Red blood cells` warning | 7 days |
| `Plasma` warning | 30 days |
| `alert_repeat_hours` | 24 |
| `evaluation_interval_minutes` | 60 |

`DEFAULT_COMPATIBILITY` is the ABO/Rh matrix in section 4.4; `same_group_components` is
`["Platelets", "Plasma"]`.

### 5.4 A-08 validation rules

`validateAdminSettings(input)` returns `{ ok: true, value }` or `{ ok: false, errors: [{ field, message }] }`.

| Field | Range / rule |
|---|---|
| critical / urgent / campaign distance | 1–100 km |
| proximity / recency weight | 0–1 each; sum must be 1.00 ± 0.001 |
| recency cap | 1–3650 days |
| minimum notification interval | 0–365 days |
| urgent escalation after | 0–72 hours |
| urgent escalation batch | 1–500 |
| critical escalation after | 1–240 minutes |
| critical distance extension | 0–50 km |
| reservation hold | 1–72 hours |
| low-stock threshold | 0–100 |
| expiry warning window | 0–365 days per component |
| alert repeat | 1–168 hours |
| evaluation interval | 5–1440 minutes |
| areas | 1–100 entries; names 1–120 chars; `lat` −90..90; `lng` −180..180; English names unique (case-insensitive) |
| compatibility | every donor group has a non-empty list of valid blood groups; no duplicates |

Error messages are stable codes used by the UI: `required`, `invalid`, `sum`, `length`, `duplicate`.
The full object is written in one transaction by `saveAdminSettings`.

### 5.5 A-05 flag rules (`src/lib/admin/flags.ts`)

Controlled values:

```ts
FLAG_ENTITY_TYPES = ["request", "campaign", "organization"]
FLAG_ACTIONS = ["hide", "dismiss"]
```

`validateFlagInput`:

* `entityType` must be one of the three values;
* `entityId` required;
* `reason` trimmed, 3–500 characters.

`validateFlagResolution`:

* `flagId` required;
* `action` must be `hide` or `dismiss`;
* `hide` requires a reason of at least 3 characters;
* `dismiss` reason is optional.

`isOpenFlag(status)`, `isFlagEntityType`, `isFlagAction`, `flagEntityLabelKey` are small guards.

### 5.6 A-06 audit filtering (`src/lib/admin/audit.ts`)

* `AUDIT_PAGE_SIZE = 50`.
* Filters: `q`, `action`, `role`, `from`, `to`, `page`.
* Empty/absent text values become `""`; page clamps to >= 1; first value wins if Next passes arrays.
* `auditPageHref(filter, page)` preserves filters and omits `page=1`.
* `auditActionKey(action)` -> `admin.audit.action.<action>`.
* `humanizeAuditAction(action)` -> readable fallback (underscores to spaces) for unknown actions.

### 5.7 A-07 report ranges (`src/lib/admin/reports.ts`)

* Karachi is UTC+05:00, no DST.
* `pktToday(now)` returns the PKT calendar date.
* `resolveReportRange(from, to, now)`:
  * default `to = today` (PKT), default `from = to - 29 days` => 30 inclusive days;
  * explicit valid dates are kept;
  * invalid `from` falls back to the default window; invalid `to` falls back to today;
  * a valid reversed range (`from > to`) returns `null`; the page then uses the default;
  * returns `from`, `to`, `fromIso`, `toExclusiveIso`; the SQL range is
    `>= fromIso AND < toExclusiveIso` (exclusive end).
* `isReportTab` accepts only `requests`, `donations`, `inventory`.

### 5.8 A-07 request report contract

`src/lib/admin/reports-data.ts`:

```ts
export async function loadRequestReport(range: ReportRange): Promise<RequestReport | null> {
  if (!(await relationExists("requests"))) return null;
  // ... four queries ...
}
```

This is the **only place** that currently decides whether the request tab is active. If the table
exists, the tab renders real data. If it does not, the page shows a clear unavailable state.

---

## 6. Server/data layer, function by function

### 6.1 `src/lib/admin/inventory-data.ts`

| Function | Responsibility |
|---|---|
| `loadConsolidatedInventory(now?)` | Runs the one inventory query, converts rows, aggregates totals and banks using settings |
| `loadBankInventory(bankId)` | Bank header + all non-archived batches + totals, `null` if missing or not a verified bank |
| `loadOversight()` | Pending organizations, pending campaigns, open flags, oldest timestamps, `pendingRequests: null` |

### 6.2 `src/lib/admin/settings-data.ts`

| Function | Responsibility |
|---|---|
| `loadAdminSettings()` | Reads `matching`, `monitoring`, `karachi_areas`, `compatibility`; parses JSON; merges defaults for missing keys |
| `saveAdminSettings(actorUserId, settings)` | Upserts the four keys in one transaction; stamps `updated_by`/`updated_at` |

`mergeSettings` is used so a missing/partial row still produces a complete object for A-01 and the
settings form.

### 6.3 `src/lib/admin/flags-data.ts`

`createFlag({ reporterUserId, entityType, entityId, reason })`:

* campaign: must exist and `status = 'approved'`; label = `title_en`;
* organization: must exist and `verification_status = 'verified'`; label = `name`;
* request: the table is present; `open`/`partially_fulfilled` are flaggable; label =
  `request_number`; the `relationExists` check remains only as a compatibility fallback;
* duplicate check: same reporter + type + id + `status='open'` -> `already_flagged`;
* inserts the flag and returns `{ ok: true, id, entityLabel }`.

Returns codes:

```ts
"not_found" | "not_visible" | "already_flagged" | "request_module_unavailable"
```

`listOpenFlags()`:

* joins `users` for `reporter_name`;
* `status='open'`, oldest first, limit 100.

`resolveFlag({ flagId, action, reason, adminUserId })`:

* inside one transaction, `SELECT ... FOR UPDATE`;
* missing -> `not_found`; not open -> `already_resolved`;
* `dismiss`: updates the flag to `dismissed`, stores optional reason, returns;
* `hide`:
  * campaign: update `campaigns` where status in (`approved`, `pending_approval`) to
    `status='cancelled', cancelled_at=now(), updated_at=now()`; returns `organization_id`;
  * organization: update `organizations` to `verification_status='suspended'`,
    `status_reason=reason`; inserts a `verification_history` row with decision `suspended`;
  * request: cancels the request, sets `cancelled_at`/`cancel_reason`, writes `request_history` and
    returns the hospital organization id;
* after content change, **all open flags on the same entity** become `hidden` with reviewer/time/reason;
* returns `{ action, entityType, entityId, entityLabel, organizationId }` for the API's notification step.

### 6.4 `src/lib/admin/audit-data.ts`

`listAuditEntries(filter)` builds a parameterized query:

* optional `action = $1`;
* optional `role = $2`;
* optional text `q` over the actor's full name, action, entity type and details (`ILIKE`);
* optional `from`/`to` as `$4::timestamptz`, `$5::timestamptz`;
* `count(*) OVER()` gives the total for paging;
* `LIMIT 50 OFFSET (page-1)*50`;
* joins `users` for the actor name; the role is the stored `audit_log.actor_role`.

`listAuditActions()` returns `DISTINCT action` for the filter dropdown.

### 6.5 `src/lib/admin/reports-data.ts`

* `loadDonationReport(range)`:
  * donors total and by group, excluding `deleted_at`;
  * `donation_history` count between `range.from` and `range.to` (inclusive dates);
  * campaigns by status; `campaign_interests` count;
  * `request_responses` count only if the table exists, else `responses: null`.
* `loadInventoryReport()`:
  * all non-archived batches: count, units, by status;
  * expiring units and low-stock rows from `loadConsolidatedInventory()`.
* `loadRequestReport(range)`:
  * guard `relationExists("requests")`;
  * totals created / fulfilled / average hours (`fulfilled_at - created_at`);
  * by status, urgency, hospital (`JOIN organizations ON o.id = r.hospital_organization_id`);
  * uses `created_at >= $1::timestamptz AND created_at < $2::timestamptz`.

---

## 7. API contracts

### 7.1 `POST /api/flags` — any signed-in user

File: `src/app/api/flags/route.ts`.

Request:

```json
{
  "entityType": "campaign",
  "entityId": "uuid",
  "reason": "The venue details look wrong."
}
```

Validation:

* content type JSON; same-origin;
* session required (401 otherwise);
* entity type/id/reason validation (400);
* target visibility:
  * campaign must be approved;
  * organization must be verified;
  * request table must exist and status be `open`/`partially_fulfilled`.

Statuses:

| Status | Body |
|---|---|
| 200 | `{ "ok": true, "id": "flag-uuid" }` |
| 400 | `{ "ok": false, "errors": [{ field, message }] }` |
| 401 | not signed in |
| 403 | cross-origin |
| 404 | target not found |
| 409 | `not_visible`, `already_flagged`, `request_module_unavailable` |

Side effect: `recordAudit({ action: "flag_created", entityType: "flag", ... })`.

### 7.2 `POST /api/admin/flags/resolve` — administrator

File: `src/app/api/admin/flags/resolve/route.ts`.

Request:

```json
{
  "flagId": "uuid",
  "action": "hide",
  "reason": "Confirmed misleading venue details."
}
```

`action` is `hide` or `dismiss`. Hide requires reason >= 3; dismiss reason optional.

Statuses:

| Status | Body / meaning |
|---|---|
| 200 | `{ "ok": true, "action": "hide" }` or `"dismiss"` |
| 400 | validation errors |
| 401/403 | not signed in / not admin / cross-origin |
| 404 | flag not found |
| 409 | `already_resolved`, `not_hideable`, `request_module_unavailable` |

Effects:

* hide campaign -> cancelled; notification to active organizer users with category `campaign`,
  EN/UR title and body, link `/organizer/campaigns`;
* hide organization -> suspended + verification history + `notifyOrganizationDecision(..., "suspended", reason)`;
* hide request -> blocked until Module 10;
* dismiss -> flag only;
* audit: `flag_resolved` + `content_hidden` for hide, or `flag_dismissed` for dismiss;
* notification is wrapped in try/catch because the decision is already committed.

### 7.3 `POST /api/admin/settings` — administrator

File: `src/app/api/admin/settings/route.ts`.

Request shape:

```json
{
  "matching": { "...": 0 },
  "monitoring": { "...": 0 },
  "areas": [{ "name_en": "Saddar", "name_ur": "صدر", "lat": 24.8607, "lng": 67.0011 }],
  "compatibility": {
    "donor_to_recipient": { "O-": ["O-", "O+"] },
    "same_group_components": ["Platelets", "Plasma"]
  }
}
```

Statuses:

| Status | Body |
|---|---|
| 200 | `{ "ok": true }` |
| 400 | `{ "ok": false, "errors": [{ field, message }] }` |
| 401/403 | not signed in / not admin / cross-origin |

Effects: writes four `settings` rows in one transaction, stamps actor/time, records
`settings_updated` with the four keys, the matching/monitoring values and the area count.

### 7.4 Existing admin routes (unchanged)

| Route | Purpose |
|---|---|
| `POST /api/admin/verify` | organization approve/reject/suspend/reinstate |
| `POST /api/admin/accounts/status` | account deactivate/reactivate |
| `POST /api/admin/campaigns/decision` | campaign approve/reject/return |
| `GET /api/documents/[id]` | supporting document |

All follow the same convention: same-origin -> session -> admin -> validation -> transaction -> audit.

---

## 8. UI behaviour

### 8.1 `/admin` — A-01 + oversight

* **Waiting for you**: three cards (registrations, campaigns, open flags), counts, oldest waiting
  time, links to `/admin/verifications`, `/admin/campaigns`, `/admin/flags`.
* **Consolidated inventory**: one row per blood group + component, columns group, component,
  available, expiring, bank count/link, last updated and status badges (Low stock, Expiring, OK).
* **Blood banks** table: bank name, available units, expiring units, last updated and **View**.
* Empty state when no approved stock; threshold note from A-08.
* Timestamp "last updated" from the newest batch `updated_at`.

### 8.2 `/admin/banks/[id]`

* Header: bank name, area, address and phone. The query only returns verified banks, so this page
  has no suspended/status state.
* Summary card: available, expiring and last updated. The table shows each batch's units, reserved
  units and available units.
* Table: blood group, component, units, reserved, available, testing status, expiry; all
  non-archived batches (including awaiting/rejected).
* Note: read-only, no inventory write controls (Module 8.5).
* `notFound()` for a missing bank.

### 8.3 `/admin/flags`

* Open flags oldest first (limit 100); each card shows type, label, reason, reporter and report
  timestamp.
* `AdminFlagResolve` client component:
  * reason textarea;
  * **Hide/cancel** (danger) and **Dismiss** (secondary);
  * POST `/api/admin/flags/resolve`;
  * maps `already`, `not_hideable`, `request_module_unavailable` to messages.
* Hiding removes all open flags on that content; dismiss closes only the reviewed one.

### 8.4 `/admin/audit`

* Form: text search, action select (translated), role select, From/To (PKT dates), Search.
* Table: time, user/role, action, details, IP; newest first.
* Action options use `t(auditActionKey(action))` with `humanizeAuditAction` fallback.
* Paging: 50 per page; `auditPageHref` preserves filters.
* Empty state for no matching rows.

### 8.5 `/admin/reports`

* Date range (PKT, default last 30 days), Apply.
* Tabs:
  * **Requests**: real data when `requests` exists; otherwise the guard message;
  * **Donation activity**: donors total/by group, donations, campaign interest, campaigns by status;
    responses shown when `request_responses` exists;
  * **Inventory**: batches, units, expiring units, low-stock rows, batches by status.
* Privacy note: aggregate only, no donor names/phones.

### 8.6 `/admin/settings`

* Sections:
  * Matching and escalation (distances, weights, recency, interval, escalation, hold);
  * Monitoring (low-stock threshold, four expiry windows, alert repeat, evaluation interval);
  * Compatibility matrix (8 donor rows x 8 recipient checkboxes, same-group note);
  * Karachi areas (EN/UR names, lat/lng, add/remove).
* The client form submits the complete object to `/api/admin/settings`; the server validates it and
  returns `field: code` errors that the form lists under the controls.
* Save is audited; reloading reflects the stored values.

### 8.7 Donor campaign detail `FlagButton`

`src/app/donor/campaigns/[id]/page.tsx` renders two controls:

* **Report** -> `entityType="campaign"`, `entityId={c.id}`;
* **Report organizer** -> `entityType="organization"`, `entityId={c.organizationId}`.

`FlagButton`:

* opens an inline reason box (the client refuses fewer than 3 characters; the server enforces the
  500-character maximum);
* POSTs `/api/flags`;
* maps 409 codes to friendly messages;
* closes on success and shows a confirmation.

For H-05 later, use the same component with `entityType="request"` and the request id (section 12).

### 8.8 i18n

New labels in `src/lib/i18n/parts/admin.ts`:

* `admin.inventory.*`
* `admin.flags.*`
* `admin.audit.*` (including `admin.audit.action.<action>` for every action)
* `admin.reports.*`
* `admin.settings.*`

Both `en` and `ur` blocks define identical keys and placeholders. `tests/member-1/unit/i18n.test.ts`
enforces parity, uniqueness and usage.

---

## 9. Seed and demo data

`scripts/seed.ts` calls:

```ts
await ensureMember4Demo(db); // Member 4 Sprint 1
await ensureMember2Demo(db); // Member 2 Sprint 2
await adminQueueNotification(db);
```

`ensureMember2Demo`:

1. Finds verified blood banks.
2. For each bank with no `inventory_batches` rows, inserts six demo batches:
   * O- red cells, 40 units, 5 days;
   * O+ red cells, 30 units, 20 days;
   * A+ whole blood, 12 units, 3 days;
   * B+ platelets, 4 units, 1 day (low stock + expiring);
   * AB- plasma, 20 units, 25 days;
   * O- whole blood, 8 units, awaiting testing.
   Each gets an `inventory_movements` row of type `added`.
3. If `flags` is empty, inserts:
   * one open flag on an **upcoming approved campaign** (not a completed one);
   * one open flag on the verified organizer organization.
4. Prints `+ inventory batches...` / `+ demo flags...` only when inserting.

It is check-then-insert, so `pnpm db:seed` is safe repeatedly. The campaign target query is
deliberately `status='approved' AND starts_at > now()` because the earlier seed could point a flag
at a campaign that auto-completed, making it non-hideable.

Current demo counts after a clean reset+seed:

* 12 inventory batches (6 per verified bank);
* 2 open flags;
* 4 campaigns;
* 1 compatibility setting row.

Reset:

```powershell
pnpm db:reset
pnpm db:seed
```

---

## 10. Tests and verification

### 10.1 New test files

| File | Covers |
|---|---|
| `tests/member-2/inventory.test.ts` | totals across banks, component windows, low stock, empty/ordering, bank summaries |
| `tests/member-2/settings.test.ts` | ranges, weight sum, areas, compatibility, expiry window |
| `tests/member-2/flags.test.ts` | flag input/resolution, entity/action guards, label keys |
| `tests/member-2/audit.test.ts` | filter normalization, paging links, action labels |
| `tests/member-2/reports.test.ts` | PKT today, default/custom/reversed ranges, tabs |

### 10.2 Results

| Gate | Result |
|---|---|
| `pnpm test` | **559 / 559 pass**, 22 files, 0 fail |
| Member 2 tests | **70** (32 Sprint 1 + 38 Sprint 2) |
| `pnpm typecheck` | clean |
| `pnpm build` | success; 62 pages; all new routes present |
| `pnpm db:seed` | migration 010 applied; inventory/flags seeded; idempotent |

### 10.3 Live checks performed

* Admin login; `/admin` 200 with consolidated inventory, oversight cards and two bank links.
* `/admin/banks/[id]` 200, read-only note.
* `/admin/audit` 200; filters and `settings_updated`, `flag_created`, `flag_dismissed`,
  `content_hidden` rows visible.
* `/admin/reports?tab=donations|inventory` 200; `?tab=requests` 200 with real request aggregates.
* `/admin/settings` 200; valid current settings POST 200; empty POST 400 with field errors.
* Donor flag create 200; admin queue shows it; admin dismiss 200; queue clears; audit rows.
* Admin hide seeded campaign flag 200: campaign `cancelled`, flag `hidden`, organizer notification
  `Campaign cancelled`, audit `content_hidden`; DB reset+seed afterward.
* Donor `/admin` -> 307; donor admin APIs -> 403; fake ids -> 404; request flag -> 200 (duplicate
  409, hide 200, hospital notified).
* Server stopped after the checks; the code commit was clean.

### 10.4 Commands

```powershell
pnpm db:seed
pnpm test
pnpm typecheck
pnpm build
pnpm dev
```

Manual cases: `tests/member-2/SPRINT-2-MANUAL-TEST-CASES.md`.
Execution evidence: `tests/member-2/SPRINT-2-RESULTS.md`.

### 10.5 Production-cookie note

`pnpm start` sets a `Secure` session cookie. For browser testing over plain HTTP use `pnpm dev`.
Scripted checks can replay the cookie, but that is not a product issue.

---

## 11. Known gaps, limits and traps

| Item | Status / impact |
|---|---|
| A-07 request report | Complete and active; reads `requests` (migration `011`) |
| Request flag creation | Complete; H-05 **Report**, `open`/`partially_fulfilled` only |
| Request hide/cancel | Complete; cancels the request, writes history and notifies the hospital |
| Donation report donor responses | Available from `request_responses` (Module 13) |
| Request demo data | Seeded by `ensureMember5Demo` |
| Screenshots A-01/A-05/A-06/A-07/A-08 | Optional visual evidence; HTTP/manual evidence exists |
| Low-stock threshold | A-01 uses the global `monitoring.default_low_stock_threshold`, not per-bank B-05 thresholds |
| Lists | 100 flags, 100 accounts, 50 audit rows per page |
| Stale flag edge | A flag on a campaign that later auto-completes is not hideable; admin can dismiss. Seed now targets future approved campaigns |
| Inventory write | Deliberately absent for admins (8.5) |
| `requests` schema | Owned by Member 5 / Module 10; Member 2 never created it |

---

## 12. MEMBER 5 INTEGRATION CONTRACT — completed record

> **Completed 4 December 2026.** All steps below were implemented and verified by
> `scripts/verify-requests.mjs` (131/131). The section is retained as the integration record; it is
> not outstanding work.

This section records the request-dependent integration. A-01/A-05/A-06/A-07/A-08 are complete; the
steps below are history, not remaining work.

### 12.1 State at handoff time (before Module 10)

* `src/lib/admin/db-utils.ts` provides:

  ```ts
  export async function relationExists(name: string): Promise<boolean> {
    const { rows } = await query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = $1
       ) AS exists`,
      [name],
    );
    return rows[0]?.exists ?? false;
  }
  ```

* `loadRequestReport` returns `null` when `requests` is absent (the active table makes this a fallback).
* `createFlag` returns `request_module_unavailable` only when `requests` is absent.
* `resolveFlag` now cancels a request on hide; the original pre-merge branch returned the unavailable code.
* At handoff time no `requests` migration existed; migrations ended at `010_admin_oversight`. Member 5
  later added `011_hospital_requests`.

### 12.2 Minimum request schema the current code expects

The code was written against this contract. If Module 10 uses different names, adapt the code
locations listed in 12.3 **or** create a compatibility view; do not create a second `requests` table.

```sql
CREATE TABLE requests (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number          TEXT NOT NULL UNIQUE,
  hospital_organization_id UUID NOT NULL REFERENCES organizations (id),
  blood_group             TEXT NOT NULL,        -- one of the eight SRS groups
  component               TEXT NOT NULL,        -- Whole blood | Red blood cells | Platelets | Plasma
  units                   INTEGER NOT NULL CHECK (units > 0),
  urgency                 TEXT NOT NULL,        -- Critical | Urgent | Planned (display only)
  status                  TEXT NOT NULL DEFAULT 'open',
  needed_by               TIMESTAMPTZ NOT NULL,
  delivery_date           DATE,                 -- Module 17, optional for A-07
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  fulfilled_at            TIMESTAMPTZ,
  cancelled_at            TIMESTAMPTZ,
  cancel_reason           TEXT
);
```

Statuses the current code knows:

| Status | Meaning for Member 2 |
|---|---|
| `open` | visible to request flagging |
| `partially_fulfilled` | visible to request flagging |
| `fulfilled` | counts as fulfilled in A-07 |
| `cancelled` | hidden/closed; not flaggable |
| `expired` | closed; not flaggable |

If Module 10 uses different spellings/casing, update:

* `createFlag` visibility list `["open", "partially_fulfilled"]`;
* `loadRequestReport` `status = 'fulfilled'`;
* any UI status mapping you add.

Recommended indexes:

```sql
CREATE INDEX idx_requests_created_at ON requests (created_at);
CREATE INDEX idx_requests_status ON requests (status);
CREATE INDEX idx_requests_hospital ON requests (hospital_organization_id);
CREATE INDEX idx_requests_number ON requests (request_number);
```

`delivery_date` is **not required** by A-07. Module 17 adds it for notifications and screens; it can
exist without changing Member 2.

### 12.3 Exact code locations to change

| # | File / function | Current state | Required change |
|---|---|---|---|
| 1 | `src/lib/admin/reports-data.ts` -> `loadRequestReport` | Guard + queries | Keep guard; verify column/status names; adapt if Module 10 differs |
| 2 | `src/lib/admin/flags-data.ts` -> `createFlag` request branch | Queries `request_number`, `status` | Keep; adapt names/status values if needed |
| 3 | `src/lib/admin/flags-data.ts` -> `resolveFlag`, final `else` | Completed: cancels the request, writes history and returns the hospital org id | Historical — implemented |
| 4 | `src/app/api/admin/flags/resolve/route.ts` hide branch | Handles campaign/organization only | Add request notification (hospital users; optionally matched donors via Member 1 service) |
| 5 | `src/app/hospital/requests/[id]/page.tsx` (H-05) | Campaign/organization flag buttons exist only on the donor campaign page | Add the same `FlagButton` to H-05 request detail |
| 6 | `tests/member-2/*` and `tests/member-5/*` | No request integration test | Add request report/flag/hide tests |
| 7 | `docs/WIREFRAMES.md`, `TRACEABILITY*.md`, `SPRINT-2-BACKLOG.md` | 16.1/16.3 partial | Mark complete after acceptance |
| 8 | `scripts/seed.ts` | No demo requests | Add demo requests in Member 5's seed (do not put them in Member 2's function) |

### 12.4 Step-by-step activation

1. **Create the request migration.**
   * Next free number, normally `011_request_*`.
   * Do not edit `010_admin_oversight`.
   * If Member 5 already has a conflicting `010`, renumber before merge and update docs.

2. **Create the table/indexes and status values.**
   * Match section 12.2 or adapt the code locations listed in 12.3.
   * Seed at least one `open` and one `partially_fulfilled` request for A-07/demo.

3. **Verify A-07 activation.**
   * `relationExists("requests")` must be true.
   * Open `/admin/reports?tab=requests` as admin.
   * Expected: created/fulfilled/average-hours and by-status/by-urgency/by-hospital tables, not the guard.
   * If it still shows the guard, the table name/schema is wrong, or the page cache needs a reload.

4. **Wire request flag creation.**
   * Current branch already works when the table exists:
     ```ts
     const { rows } = await query<{ request_number: string; status: string }>(
       "SELECT request_number, status FROM requests WHERE id::text = $1",
       [input.entityId],
     );
     const request = rows[0];
     if (!request) return { ok: false, code: "not_found" };
     if (!["open", "partially_fulfilled"].includes(request.status)) {
       return { ok: false, code: "not_visible" };
     }
     label = request.request_number;
     ```
   * Add a `FlagButton` on H-05 with the same labels as the campaign page.

5. **Wire request hide/cancel.**
   * Replace the final `else` in `resolveFlag` with something like:
     ```ts
     } else {
       const updated = await tx.query<{ hospital_organization_id: string }>(
         `UPDATE requests
             SET status = 'cancelled',
                 cancelled_at = now(),
                 cancel_reason = $2,
                 updated_at = now()
           WHERE id::text = $1
             AND status IN ('open', 'partially_fulfilled')
           RETURNING hospital_organization_id`,
         [flag.entity_id, input.reason],
       );
       if (updated.rows.length === 0) return { ok: false, code: "not_hideable" };
       organizationId = updated.rows[0].hospital_organization_id;
     }
     ```
   * The generic block after this already sets **all open flags** on that request to `hidden`.
   * The API already audits `flag_resolved` + `content_hidden`.

6. **Add request notification in the API.**
   * `resolveFlag` returns `organizationId` = hospital organization id.
   * In `src/app/api/admin/flags/resolve/route.ts`, extend the `if (result.action === "hide")` block:
     ```ts
     if (result.entityType === "request" && result.organizationId) {
       // Notify active hospital users; use Member 1's request service if available:
       // notifyRequestChanged(...) or createNotification({ category: "request", ... })
     }
     ```
   * Keep the existing try/catch: notification failure must not undo the cancel.
   * Match the bilingual notification style already used for campaign cancellation.
   * Do not expose patient information.

7. **Add demo requests.**
   * Put them in Member 5's `ensureMember5Demo`/seed, not in `ensureMember2Demo`.
   * At least one `open` request is needed for the A-07 request tab and request flag demo.
   * Add an `open` request by a hospital user for `hospital@demo.wasl`.

8. **Run the gates.**
   ```powershell
   pnpm db:seed
   pnpm test
   pnpm typecheck
   pnpm build
   ```

9. **Run the acceptance checks in 12.8.**

10. **Update documentation and cards.**
    * `docs/WIREFRAMES.md`: A-07 request tab now real; request flag/hide done.
    * `docs/TRACEABILITY.md`: FR-ADM-03/04/07 complete.
    * `docs/TRACEABILITY-SPRINT-2.md`: 16.1/16.3 complete.
    * `docs/SPRINT-2-BACKLOG.md`: Member 2 14/14 done.
    * `docs/member-2/IMPLEMENTATION-NOTES.md` and `MODULE-15-16-ADMIN.md`: remove the guard note.
    * `tests/member-2/SPRINT-2-RESULTS.md`: add request checks.

### 12.4.1 What "complete" means for Member 2

Member 2 is complete only when all of these are true:

* A-07 **Requests** tab shows real request aggregates, not the guard.
* A hospital user (or any signed-in user who can open the request) can flag an `open` or
  `partially_fulfilled` request from H-05.
* Duplicate request flag returns 409 `already_flagged`.
* An admin can hide/cancel a flagged request with a reason.
* The request becomes `cancelled` (and records time/reason).
* All open flags on that request become `hidden`.
* The hospital is notified; audit has `flag_resolved` and `content_hidden`.
* No patient PII appears in reports or notifications.
* `pnpm test`, `pnpm typecheck`, `pnpm build` still pass.

### 12.5 Request flags and the `flags` table

No new flag migration is needed. `entity_id` is text and `entity_label` snapshots `request_number`.
`createFlag` already accepts `entityType: "request"` because `FLAG_ENTITY_TYPES` includes it.

At handoff time request flagging failed because:

1. `relationExists("requests")` was false; and
2. the H-05 screen did not yet render `FlagButton`.

Both are now done: migration `011_hospital_requests` exists and H-05 renders the control for active
requests.

### 12.6 Notifications

Member 1's Module 14 notification foundation is available:

* `createNotification` for in-platform notifications;
* `notifyRequestChanged` / request notification content in `src/lib/notifications/request-service.ts`;
* `notification_deliveries` records external channel attempts.

For a hidden request, notify:

* the hospital organization's active users (category `request` or equivalent, link to the request);
* optionally matched donors only if Module 13/14 dedupe/escalation is ready; do not invent a new
  notification path.

Keep the notification content bilingual, include the request number and reason, and exclude patient
identity. Follow the campaign-cancellation pattern in
`src/app/api/admin/flags/resolve/route.ts`.

### 12.7 Migration coordination

Current latest: `010_admin_oversight`.

Rules:

* Add `011_request_*` (or the next free number).
* Never edit `001`–`010`; `schema_migrations` already records them.
* If another branch also has `010_...`, one side must renumber **before** merge.
* Do not create the `requests` table inside `010_admin_oversight` or any Member 2 file.
* If `requests` is a view rather than a table, `relationExists("requests")` still works because it
  checks `information_schema.tables`; use a real table or view for the guard.

### 12.8 Acceptance checks for Member 5

Run with `pnpm dev` and admin `admin@wasl.pk` / `WaslAdmin#2026`; donor
`+923009876543` / `WaslDemo#2026`; hospital `hospital@demo.wasl` / `WaslDemo#2026`.

| # | Step | Expected |
|---|---|---|
| 1 | `pnpm db:seed`; open `/admin/reports?tab=requests` | Real request totals, no guard |
| 2 | Filter a date range with requests | Counts restricted to range; PKT boundaries |
| 3 | Open H-05 request detail as the hospital user | **Report** button visible |
| 4 | Submit a 3+ character reason | 200; request appears in `/admin/flags` |
| 5 | Submit again | 409 `already_flagged` |
| 6 | Admin opens `/admin/flags` | Request label/reason/reporter shown |
| 7 | Admin **Dismiss** | 200; request unchanged; audit `flag_dismissed` |
| 8 | Create another request flag; admin **Hide/cancel** with reason | 200; request `cancelled`; all flags `hidden`; audit `flag_resolved` + `content_hidden` |
| 9 | Check hospital notifications | Bilingual notification with request number/reason; no patient PII |
| 10 | Using a stale open flag whose request is already closed, try **Hide/cancel** | 409 `not_hideable` |
| 11 | `pnpm test`, `pnpm typecheck`, `pnpm build` | All pass |

### 12.9 What not to do

* Do not add a second request table or a second flag table.
* Do not change `/api/flags` response shapes; the donor UI and tests depend on `{ ok, id }`.
* Do not change `flag_created`/`flag_resolved`/`content_hidden` action names; the audit filter and
  docs use them.
* Do not remove `relationExists("requests")`; it is what keeps pre-Module-10 environments working.
* Do not return request detail to the admin queue by joining `requests`; the label snapshot is
  intentional so the queue works before Module 10.
* Do not put Member 5 demo requests in `ensureMember2Demo`.
* Do not expose patient name/phone in reports or notifications.
* Do not edit an applied migration.

### 12.10 Suggested tests for the request integration

* `loadRequestReport` returns `null` without `requests` (existing behavior; guard test).
* With a test table: created/fulfilled counts, average hours, by status/urgency/hospital.
* Request flag on `open` -> 200; on `cancelled` -> 409 `not_visible`; duplicate -> 409.
* Hide request -> status cancelled; flags hidden; audit rows.
* Non-admin resolve -> 403; fake request -> 404; already resolved -> 409.
* No patient fields in report DTOs.

---

## 13. Continuation guide for another LLM

### 13.1 Read order

1. `docs/member-2/IMPLEMENTATION-NOTES.md` — human narrative.
2. `docs/member-2/API.md` — request/response contract.
3. `docs/member-2/DATA-MODEL.md` — schema and invariants.
4. `src/lib/admin/*.ts` — pure rules and data access.
5. `src/app/admin/*` and `src/components/forms/*` — UI.
6. `tests/member-2/*` — behaviour.
7. This file section 12 before touching anything request-related.

### 13.2 Conventions to follow

* Next.js 15 App Router, React Server Components, TypeScript strict.
* Administrator API order: same-origin -> session -> role admin -> validation -> transaction -> audit -> notification.
* JSON success `{ ok: true }`; failure `{ ok: false, error: { code } }`; validation
  `{ ok: false, errors: [{ field, message }] }`.
* Use `query` / `transaction` from `@/lib/db`; parameterized SQL only.
* Use `recordAudit`, `createNotification`, `notifyOrganizationDecision`.
* Add labels to both `en` and `ur` in `src/lib/i18n/parts/admin.ts`; placeholders identical.
* Add migrations; never edit applied ones.
* Tests are `node:test` + `node:assert/strict`, auto-discovered by `tests/run-all.ts`.

### 13.3 Common traps

| Trap | Avoid |
|---|---|
| `entity_id` is text | Compare with `id::text = $1`, not `id = $1` |
| `status` casing | Our code expects lowercase `open`, `partially_fulfilled`, `fulfilled`; confirm Module 10 |
| PGlite `count` types | Cast `count(*)::text` and `Number(...)` |
| Date range | PKT boundaries; SQL is `>= fromIso AND < toExclusiveIso` |
| Audit dates | Pass ISO strings with `$::timestamptz` |
| Notification failure | Keep the try/catch; decision already committed |
| Migration collisions | Renumber before merge; never duplicate `id` |
| Request guard | Do not remove it just to "make the tab work" before the table exists |
| Seed idempotency | Check-then-insert; do not blindly insert duplicates |
| Demo flag target | Use a future approved campaign, not one that may auto-complete |

### 13.4 Where to look for the change

```powershell
git show --stat e91dc33
git show e91dc33 -- src/lib/db/migrations.ts
git show e91dc33 -- src/lib/admin
git show e91dc33 -- src/app/admin
git show e91dc33 -- tests/member-2
```

### 13.5 Definition of done for this work

* 14/14 Member 2 cards done (after Member 5 integration).
* 559 tests pass; new integration tests included.
* `pnpm typecheck` and `pnpm build` clean.
* Request report and request flags exercised with real request rows.
* Docs/traceability/backlog updated, no "guard" caveat left.
* No patient PII in reports/notifications.
* Commit message explains the request activation and the migration number.

---

## 14. Appendix

### 14.1 Demo accounts

| Role | Credential |
|---|---|
| Administrator | `admin@wasl.pk` / `WaslAdmin#2026` |
| Hospital | `hospital@demo.wasl` / `WaslDemo#2026` |
| Blood bank | `bank@demo.wasl` / `WaslDemo#2026` |
| Blood bank 2 | `bank2@demo.wasl` / `WaslDemo#2026` |
| Organizer | `organizer@demo.wasl` / `WaslDemo#2026` |
| Pending org | `pending@demo.wasl` / `WaslDemo#2026` |
| Rejected org | `rejected@demo.wasl` / `WaslDemo#2026` |
| Donor | `+923009876543` / `WaslDemo#2026` |

### 14.2 Key routes

```text
/admin
/admin/banks/[id]
/admin/flags
/admin/audit
/admin/reports?tab=requests|donations|inventory
/admin/settings
/api/flags
/api/admin/flags/resolve
/api/admin/settings
```

### 14.3 Documentation index

| Document | Purpose |
|---|---|
| `docs/member-2/README.md` | Documentation index and current status |
| `docs/member-2/MEMBER-2-HANDOFF-FOR-MEMBER-5.md` | This handoff and the Member 5 contract |
| `docs/member-2/IMPLEMENTATION-NOTES.md` | Full Member 2 implementation narrative |
| `docs/member-2/API.md` | API request/response contract |
| `docs/member-2/DATA-MODEL.md` | Schema, flags, compatibility, seed |
| `docs/member-2/USER-MANUAL-ADMIN.md` | Administrator operating manual |
| `docs/member-2/MODULE-15-16-ADMIN.md` | Module delivery note |
| `docs/TRACEABILITY.md` | FR-ADM statuses |
| `docs/TRACEABILITY-SPRINT-2.md` | Modules 14–17 Sprint 2 traceability |
| `docs/SPRINT-2-BACKLOG.md` | Card status (Member 2 14/14) |
| `docs/WIREFRAMES.md` | Screen status |
| `tests/member-2/SPRINT-2-MANUAL-TEST-CASES.md` | Manual/HTTP test cases |
| `tests/member-2/SPRINT-2-RESULTS.md` | Execution evidence |

### 14.4 Commit facts

```text
e91dc33 feat(admin): complete Member 2 Sprint 2 administration
48 files changed, 4777 insertions(+), 360 deletions(-)
tests: 559/559 pass, 22 files
typecheck: clean
build: 62 pages, success

185df82 Member 2: Added a handoff that documents my changes and implementation as well as gives context for Member 5's work that needs to be done to finish my part in Sprint 2.
2 files changed, 1388 insertions(+)
```

### 14.5 Final note

Do not re-implement A-01/A-05/A-06/A-07/A-08. All request-dependent work is complete: Member 5
supplied the `requests` table and cancel transition, and `scripts/verify-requests.mjs` passes 131/131.
Section 12 is retained as the completed integration record; update the traceability/cards only if a
future change touches this area.
