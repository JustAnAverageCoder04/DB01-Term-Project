# Member 4 — Data model changes (migration `007_donor_campaign_m4`)

Existing tables used unchanged: `users`, `donors`, `organizations`, `campaigns`, `notifications`, `settings`, `sessions`, `audit_log`.
The migration only **adds**; nothing is dropped or renamed, so earlier members' data keeps working.

## New tables

**`donation_history`** (FR-DON-03, FR-DON-04, A-19)

| Column | Meaning |
| --- | --- |
| `id` | primary key |
| `donor_id` | the donor; `NULL` after the donor deletes their account (row kept, link removed) |
| `donated_on` | the date of the donation |
| `place` | free text, 2–120 characters |
| `source` | `self_reported` (shown as "Self reported") or `recorded_by_org` (shown as "Recorded by org") |
| `recorded_by_organization_id` | organizer who recorded it (`NULL` for self reported) |
| `campaign_id` | the campaign it came from (for O-03 entries) |
| unique index | one entry per (campaign, donor) so a donor cannot be recorded twice for a drive |

**`campaign_interests`** (FR-CAM-07): `campaign_id`, `donor_id`, `created_at`; primary key on the pair, so a donor counts once.

## New columns

`campaigns`: `contact_phone`, `contact_email`, `attendees`, `donations_count`, `outcome_recorded_at`,
`approved_snapshot` (JSON of the last approved version, used by A-29), `cancelled_at`.
`donors`: `reminder_last_sent_for` (the last-donation date the reminder was already sent for), `deleted_at`.

## Settings used

`karachi_areas` (A-18, names + coordinates) and `matching.campaign_notice_distance_km` (15 km, A-21) — both already existed.

To start again from nothing: `pnpm db:reset && pnpm db:seed`.


---

# Module 13 — migration `012_donor_matching` (Sprint 2)

Adds tables only (plus one nullable column). Nothing existing is dropped or renamed.

| Table | Purpose |
| --- | --- |
| `request_matches` | one row per potential match: `rank`, `score`, `proximity`, `recency`, `distance_km`, `notified`, `notified_at`, `wave` (1 first, 2 escalation), `suppressed` (donated within the minimum interval, so stored but not notified). Unique on (request, donor) |
| `request_responses` | the donor's **current** response: `willing` / `declined` / `withdrawn`, `responded_at`. Unique on (request, donor) |
| `request_response_log` | every response and withdrawal, time-stamped (FR-NOT-01) |
| `request_escalations` | one row per escalation that has run (`urgent_next_batch`, `critical_extended_distance`), unique per request, so an escalation runs once |
| `donation_history.request_id` | nullable link used when a hospital records "Donation completed" (FR-NOT-03); unique per (request, donor) |

Settings used (A-08, no new settings): `matching.*` distances, weights, recency cap, minimum interval, escalation times and batch; `compatibility`; `areas`.
