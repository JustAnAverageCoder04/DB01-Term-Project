# Member 2 — Data model changes (migration `003_campaigns`)

Member 2's only schema change is the `campaigns` table, introduced in migration `003_campaigns`
for the campaign review screen (A-04). Everything else is read-only for the administrator area.

## 1. New table — `campaigns`

Campaigns belong to Module 6 (Member 4). The table was added by Member 2 because A-04 cannot review
anything without it; the column names were agreed with Member 4, whose migration
`007_donor_campaign_m4` later extends the same table (section 4). It is additive: nothing is
dropped or renamed, so earlier data keeps working. The foreign keys and CHECK constraints below
enforce the SRS controlled values (DR-01).

| Column | Type | Meaning |
| --- | --- | --- |
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | campaign id |
| `organization_id` | `UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE` | the organizer |
| `title_en`, `title_ur` | `TEXT NOT NULL` | bilingual title (NFR-LOC-01) |
| `description_en`, `description_ur` | `TEXT NOT NULL DEFAULT ''` | bilingual description |
| `starts_at` | `TIMESTAMPTZ NOT NULL` | drive start, stored in UTC and shown in PKT |
| `ends_at` | `TIMESTAMPTZ` | optional end |
| `venue` | `TEXT NOT NULL` | venue name/address |
| `area` | `TEXT` | Karachi area |
| `target_groups` | `TEXT[] NOT NULL DEFAULT '{}'` | targeted blood groups; empty = all |
| `status` | `TEXT NOT NULL DEFAULT 'draft'` | one of the six SRS 4.2 statuses (below) |
| `review_reason` | `TEXT` | the reason stored when the administrator rejects or returns the campaign |
| `reviewed_by` | `UUID REFERENCES users (id) ON DELETE SET NULL` | administrator who last reviewed it |
| `reviewed_at` | `TIMESTAMPTZ` | when that decision was made |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | submission time, used for the waiting time |
| `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | last change |

**Controlled status values (CHECK constraint, SRS 4.2):**

```text
draft · pending_approval · approved · rejected · cancelled · completed
```

A-04 may only move a campaign **out of `pending_approval`**:

| Decision | New status | Reason |
| --- | --- | --- |
| `approve` | `approved` | not required |
| `reject` | `rejected` | required |
| `return` | `draft` | required (return for changes) |

**Indexes**

```sql
CREATE INDEX idx_campaigns_status ON campaigns (status, created_at ASC);
CREATE INDEX idx_campaigns_org    ON campaigns (organization_id);
```

The first index supports the Pending Approval queue ordered oldest first; the second supports the
organizer's own lists.

## 2. Sprint 2 additions — migration `010_admin_oversight`

Additive only: one new table plus one new `settings` row. Nothing is dropped or renamed.

### `flags` (A-05)

| Column | Type | Meaning |
| --- | --- | --- |
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | flag id |
| `reporter_user_id` | `UUID REFERENCES users (id) ON DELETE SET NULL` | who reported it |
| `entity_type` | `TEXT NOT NULL CHECK (entity_type IN ('request','campaign','organization'))` | what was reported |
| `entity_id` | `TEXT NOT NULL` | target id as text; keeps the flag queue independent of the target table and works for campaigns, organizations and requests |
| `entity_label` | `TEXT NOT NULL` | title/name/number captured at report time, so the queue never depends on another module's table |
| `reason` | `TEXT NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 500)` | the user's reason |
| `status` | `TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','hidden','dismissed'))` | A-05 queue state |
| `reviewed_by` / `reviewed_at` | `UUID` / `TIMESTAMPTZ` | the administrator and time of the decision |
| `resolution_reason` | `TEXT` | reason stored when hiding or dismissing |
| `created_at` | `TIMESTAMPTZ NOT NULL DEFAULT now()` | queue age |

```sql
CREATE INDEX idx_flags_status ON flags (status, created_at ASC);
CREATE INDEX idx_flags_entity ON flags (entity_type, entity_id);
CREATE UNIQUE INDEX uq_flags_open_reporter
  ON flags (reporter_user_id, entity_type, entity_id)
  WHERE status = 'open';
```

The partial unique index allows one **open** report per user per item and still keeps the history
after it is hidden or dismissed.

### `settings.compatibility` (A-08)

A new JSONB row (inserted with `ON CONFLICT DO NOTHING` so an existing value is never overwritten):

```json
{
  "donor_to_recipient": {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"]
  },
  "same_group_components": ["Platelets", "Plasma"]
}
```

Whole blood and red blood cells use the matrix; platelets and plasma require the same group (SRS
4.2 / Module 13.2). Member 4's matching module reads this row; A-08 is the only writer.

## 3. Tables read but not changed

| Table | Used for |
| --- | --- |
| `users` | account list and status (A-03); target/reviewer references |
| `organizations` | organization name, type and `verification_status` (A-02, A-03) |
| `organization_documents` | supporting documents opened from A-02 (DR-04) |
| `verification_history` | the decision history shown on A-02 |
| `audit_log` | written by all three routes (FR-ADM-05); the A-06 viewer is delivered |
| `notifications` | decision notices (A-02 organization notice, A-04 organizer notice) |
| `settings` | A-08 reads/writes `matching`, `monitoring`, `karachi_areas`, `compatibility`; campaign forms (Member 4) read `karachi_areas` |

No new columns were added to any existing table by Member 2; `010_admin_oversight` only adds the
`flags` table and the `compatibility` settings row.

## 4. Demo data

`scripts/seed.ts` → `ensureCampaign()` inserts **one Pending Approval campaign** for
`organizer@demo.wasl` ("Clifton Community Blood Drive", Clifton, O+/O−/B+) when that organization
has no campaign yet. `ensureMember2Demo()` then:

* inserts approved and awaiting-testing batches for both verified blood banks (including an
  expiring platelet row and a low-stock row) when a bank has no batches yet, each with an `added`
  movement;
* inserts one open flag on an approved campaign and one on the verified organizer, when the `flags`
  table is empty.

Both are check-then-insert, so running `pnpm db:seed` twice does not duplicate anything. The pending
and rejected organizations that populate A-02 are part of Member 1's seed (`pending@demo.wasl`,
`rejected@demo.wasl`).

## 5. Later changes owned by Member 4

Migration `007_donor_campaign_m4` extends `campaigns` with the organizer form, donor interest and
outcome fields:

`contact_phone`, `contact_email`, `attendees`, `donations_count`, `outcome_recorded_at`,
`approved_snapshot` (JSON of the last approved version, used by the re-approval rule),
`cancelled_at`.

It also adds `donation_history` and `campaign_interests`. The full model is in
[`docs/member-4/DATA-MODEL.md`](../member-4/DATA-MODEL.md). Member 2 does not write those columns;
A-04 only changes the review columns listed in section 1.

## 6. Rebuilding from nothing

```powershell
pnpm db:reset    # deletes the local PGlite data directory (refuses if DATABASE_URL is set)
pnpm db:seed     # migrations 001…00N, demo accounts, A-02 organizations and the A-04 campaign
```

Migrations are applied in order and recorded in `schema_migrations`; `003_campaigns` must never be
edited once shared — a later change is a new migration.
