# Member 5 — Data model (Module 10, migration `011_hospital_requests`)

## `requests`

| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| request_number | text UNIQUE | `REQ-YYYY-NNNN`, counter per Karachi year |
| hospital_organization_id | uuid | owner (verified hospital) |
| created_by | uuid | user who created it |
| blood_group | text | CHECK the eight groups |
| component | text | CHECK Whole blood / Red blood cells / Platelets / Plasma |
| units | int | 1–100 |
| units_received | int | 0 ≤ received ≤ units (CHECK) |
| urgency | text | Critical / Urgent / Planned |
| status | text | open / partially_fulfilled / fulfilled / cancelled / expired |
| needed_by | timestamptz | stored as a real instant; typed in Karachi time |
| delivery_date | date NOT NULL | FR-REQ-10; read with `to_char(..., 'YYYY-MM-DD')` to avoid time-zone shifts |
| contact_person, contact_phone | text | phone as `+92…` |
| collection_bank_id | uuid NULL | optional chosen bank |
| created_at, updated_at | timestamptz | |
| fulfilled_at, cancelled_at, expired_at | timestamptz NULL | set on the matching transition |
| cancel_reason | text NULL | hospital's reason or the administrator's hide reason |

Indexes: `created_at`, `status`, `hospital_organization_id`, partial index on `needed_by` for active requests.

## `request_counters`

`year int PK`, `last_value int`. The number is taken with an atomic upsert, so two simultaneous requests never share
a number.

## `request_history`

`id`, `request_id`, `event` (`created` / `edited` / `status_changed`), `from_status`, `to_status`, `reason`,
`details jsonb` (what changed, units received), `actor_user_id` (null for automatic expiry), `created_at`.
Shown newest-first on H-05.

## `request_donor_outcomes`

`request_id`, `donor_id`, `outcome` (`contacted` / `donated` / `did_not_donate`), `recorded_by`, `recorded_at`,
`UNIQUE(request_id, donor_id)` so recording again updates the outcome.

## Tables owned by other modules (read only, guarded)

`request_offers`, `request_responses`, `request_matches`: see the contract in
[`MODULE-10-HOSPITAL-REQUESTS.md` §8](MODULE-10-HOSPITAL-REQUESTS.md).

## Audit actions added

`request_created`, `request_edited`, `request_status_changed`, `request_cancelled`, `request_expired`,
`request_outcome_recorded` (labels in English and Urdu in the A-06 viewer).
