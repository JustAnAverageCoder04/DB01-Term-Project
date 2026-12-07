# SQL Guide — every object, the rule it enforces, and how to demo it

This is the reference for the report (§5 and §7) and for the demo. It describes
what exists in the database, why it exists, and the exact command that proves it
works.

Everything below runs in `psql`:

```powershell
D:\OtherPrograms\PostgreSQL\bin\psql.exe -h 127.0.0.1 -U postgres -d bloodbank
# password: yes
```

or, if `psql` is on your PATH: `psql -U postgres -d bloodbank`.

---

## 0. Build commands

| Command | Effect |
| --- | --- |
| `npm run db:setup` | create database → reset → apply 01–04 → seed → print counts |
| `npm run db:status` | read-only: tables, row counts, number of functions/triggers/views |
| `npm run db:seed` | re-load `05_seed.sql` only (it truncates first, so it is re-runnable) |
| `npm run db:reset` | drop and recreate the `public` schema — empty database |
| `npm run db:verify` | runs 23 assertions against the rules (inside a transaction that is rolled back) |

Current state after `db:setup`: **14 tables, 18 functions, 7 triggers, 6 views**.

---

## 1. The 14 tables

| # | Table | Holds | Report note |
| --- | --- | --- | --- |
| 1 | `facility` | blood banks / donation centres | one row per bank; `facility_type` is a CHECK list |
| 2 | `staff` | employees (`Admin`, `Technician`, `Bank Staff`) | role drives screen access (BR22); `UNIQUE(staff_id, facility_id)` exists only so `donation` can reference the pair |
| 3 | `donor` | registered donors | `deferred_flag` and `eligibility_status` are tied together by `donor_deferral_consistent` |
| 4 | `product_reference` | ISBT-128 catalogue | shelf life (BR9) and storage temperature (BR10) live here |
| 5 | `hospital` | requesting hospitals | |
| 6 | `patient` | recipients | `UNIQUE(hospital_id, mrn)` |
| 7 | `donation` | one collection event | PK is the 13-char DIN (BR8); `status` supports scheduled appointments |
| 8 | `blood_unit` | one component bag | `current_facility_id` + `status_updated_at` are the two added columns |
| 9 | `testing_result` | lab results | a result belongs to a donation (`din`) and/or a unit (`unit_id`) |
| 10 | `blood_request` | hospital requests | `needed_by` is the added deadline column |
| 11 | `patient_sample` | crossmatch samples | 72-hour validity (BR17) |
| 12 | `issue` | unit → patient handover | `UNIQUE(unit_id)` = BR15 |
| 13 | `unit_status_history` | audit of status changes | added table; written only by trigger |
| 14 | `unit_transfer` | facility-to-facility movement | added table; BR20 |

### Constraints worth naming in the report

| Constraint | Table | Why it matters |
| --- | --- | --- |
| `donation_din_format` | `donation` | `CHECK (din ~ '^[0-9]{13}$')` — the ISBT-128 number can't be malformed |
| `donation_collector_facility` | `donation` | composite FK: the collector must work at the collecting facility |
| `unit_suffix_unique` | `blood_unit` | one donation can't have two "01" units |
| `unit_discard_has_reason` | `blood_unit` | no unit is discarded without a reason (BR12) |
| `testing_result_subject` | `testing_result` | a result must belong to a donation or a unit |
| `issue_unit_id_key` | `issue` | `UNIQUE(unit_id)` — a unit is issued at most once (BR15) |
| `donor_deferral_consistent` | `donor` | `deferred_flag = (eligibility_status <> 'Eligible')` |
| `request_needed_by_after_request` | `blood_request` | a deadline can't precede the request |
| `transfer_distinct_facilities` | `unit_transfer` | a transfer must go somewhere else |

---

## 2. Stored procedures (`02_functions.sql`)

| Procedure | Call | Business rule | What it does |
| --- | --- | --- | --- |
| `generate_din(facility, time)` | `SELECT generate_din(1);` | **BR8** | 3-digit facility + 2-digit year + 8-digit sequence = 13 chars |
| `split_donation(din, codes[], volumes[])` | `SELECT split_donation('0012600000001', ARRAY['E0001','E0003']);` | **BR7, BR9, BR10** | one unit per component, expiry from shelf life, storage location from class |
| `record_test(unit, type, result, tech, status)` | `SELECT record_test(5,'HIV','Negative',2);` | **BR4** | inserts a result; the trigger does the rest |
| `mark_ready(unit, by)` | `SELECT mark_ready(5, 2);` | **BR4, BR6** | refuses unless ABO/Rh + 5 infectious + antibody screen are complete and clean, and the unit is not expired |
| `quarantine_unit(unit, reason, by)` | `SELECT quarantine_unit(5,'Damaged bag',3);` | **BR12** | status + audit row |
| `discard_unit(unit, reason, by)` | `SELECT discard_unit(5,'Haemolysis',3);` | **BR12** | only from `Quarantined`, reason mandatory |
| `transfer_unit(unit, to_facility, by, reason)` | `SELECT transfer_unit(5, 2, 3, 'Stock balancing');` | **BR20** | writes `unit_transfer` and moves `current_facility_id` together |
| `issue_unit(request, unit, sample, crossmatch, by)` | `SELECT issue_unit(3, 1, 1, 'Compatible', 3);` | **BR15–BR18** | thin wrapper; validation is in the `issue` triggers |
| `refresh_unit_statuses()` | `SELECT * FROM refresh_unit_statuses();` | **BR6, BR11** | 72-hour requeue + expiry sweep; returns `(requeued, discarded)` |
| `expire_requests()` | `SELECT expire_requests();` | **BR13** | marks unfulfilled requests past `needed_by` as `Expired` |
| `set_ctx(actor, reason)` | internal | **BR18** | passes "who and why" from a procedure to the audit trigger |

**Why time-based rules need a procedure:** PostgreSQL has no trigger that fires
when time passes. `refresh_unit_statuses()` is therefore called by the app when a
page loads (and could be a scheduled job). The `v_unit_overview` view computes the
same result on the fly, so a stale row is never shown as issuable.

---

## 3. Triggers (`03_triggers.sql`)

| Trigger | Table / event | Rule | Behaviour |
| --- | --- | --- | --- |
| `trg_donation_check` | `donation` BEFORE INSERT/UPDATE | BR1, BR2, BR3, BR8 | age 18–65, no deferral, 90-day gap, DIN generated when absent |
| `trg_donation_recorded` | `donation` AFTER INSERT/UPDATE | BR2 | writes `donor.last_donation_date` |
| `trg_unit_defaults` | `blood_unit` BEFORE INSERT | BR9, BR19 | fills ABO/Rh from donor, expiry from shelf life, facility from donation, suffix |
| `trg_unit_status_change` | `blood_unit` BEFORE UPDATE OF status | BR6, BR12, BR15, BR18 | writes `unit_status_history`, sets `status_updated_at`, freezes Issued/Discarded |
| `trg_test_result` | `testing_result` AFTER INSERT/UPDATE | BR4, BR5 | stamps `last_tested_at`; a reactive result quarantines the unit and defers the donor |
| `trg_test_status_from_result` | `testing_result` BEFORE INSERT/UPDATE | BR5 | derives `test_status` from `result_value`, so a reactive result can never be stored as merely Completed |
| `trg_issue_check` | `issue` BEFORE INSERT | BR11, BR15, BR16, BR17, BR20 | the full pre-flight: ready, not expired, right group/product, sample ≤ 72 h, compatible, issuer's facility |
| `trg_issue_done` | `issue` AFTER INSERT | BR15, BR18 | marks unit `Issued`, updates request to Partially Fulfilled / Fulfilled, marks sample crossmatched |

---

**Reactive is not positive.** A screening assay is reported as *reactive* or
*non-reactive*: reactive means the test reacted and the unit must be quarantined
and confirmed - not that the donor is infected. "Positive" implies a confirmed
diagnosis, which this system never makes, so it is not offered as a result. The
status is derived from the value by `trg_test_status_from_result`, so the two can
never disagree.

---
## 4. Views (`04_views.sql`)

| View | Used by | What it gives |
| --- | --- | --- |
| `v_unit_overview` | bank inventory, unit detail | one row per unit with `effective_status` and `issuable` |
| `v_central_inventory` | hospital search (H-02) | available units per facility / group / component |
| `v_expiring_units` | bank dashboard | units expiring within 7 days |
| `v_donor_eligibility` | donor screens | age, days since last donation, next eligible date, `can_donate` |
| `v_request_queue` | hospital + bank request lists | urgency rank, issued/remaining, overdue flag |
| `v_donor_alerts` | donor home | eligible donors matching an open Emergency/Urgent request (BR21) |

---

## 5. Demo script — one command per rule

Run these in order; each shows one rule working. (Data is from `db:setup`.)

```sql
-- 1. the inventory, from the hospital's point of view (BR19)
SELECT facility_name, abo_rh, product_code, units_available, earliest_expiry::date
FROM v_central_inventory ORDER BY facility_name, abo_rh;

-- 2. every unit and its effective status (BR6, BR11, BR16)
SELECT unit_label, abo_rh, product_code, current_status, effective_status, facility_name
FROM v_unit_overview ORDER BY din, unit_suffix;

-- 3. the audit trail written by the trigger (BR12, BR15, BR18)
SELECT unit_id, old_status, new_status, changed_at::timestamp(0) AS at,
       coalesce(changed_by::text, 'system') AS by, reason
FROM unit_status_history ORDER BY history_id;

-- 4. donors: age (BR1), 90-day gap (BR2), deferral (BR3)
SELECT full_name, age, days_since_last_donation, next_eligible_date,
       eligibility_status, can_donate
FROM v_donor_eligibility ORDER BY donor_id;

-- 5. requests: urgency ordering and derived fulfilment (BR13, BR14)
SELECT request_id, patient_name, required_abo_rh, quantity, issued_units,
       remaining_units, urgency, status, overdue
FROM v_request_queue ORDER BY urgency_rank, needed_by;
```

**Failure demos** (each must be refused — copy the error into the report):

```sql
-- BR2: second donation inside 90 days
INSERT INTO donation (donor_id, collection_date_time, facility_id, staff_id,
                      donation_type, volume_ml, container_catalog_no, container_lot_no)
VALUES (1, now(), 1, 3, 'Whole Blood', 450, 'C', 'L');

-- BR1: underage donor (16)
INSERT INTO donation (donor_id, collection_date_time, facility_id, staff_id,
                      donation_type, volume_ml, container_catalog_no, container_lot_no)
VALUES (8, now(), 1, 3, 'Whole Blood', 450, 'C', 'L');

-- BR15/BR16: issuing a unit that is already issued, or not ready
SELECT issue_unit(3, 1, 1, 'Compatible', 3);   -- unit 1 is already Issued

-- BR12: discarding a unit that was never quarantined
SELECT discard_unit(2, 'test', 3);
```

Copy the exact messages — they name the rule (`BR16: unit 6 is "Quarantined"; …`),
which is the clearest evidence that the rule is enforced by the database and not
by the form.

---

## 6. Rule coverage table (for report §5)

| Rule | Where it is enforced |
| --- | --- |
| BR1 age 18–65 | `trg_donation_check` + `v_donor_eligibility` |
| BR2 90-day gap | `trg_donation_check` + `trg_donation_recorded` |
| BR3 deferral | `donor_deferral_consistent` CHECK + `trg_donation_check` |
| BR4 tests before release | `mark_ready()` |
| BR5 reactive result | `trg_test_result` |
| BR6 72-hour retest | `trg_unit_status_change` + `refresh_unit_statuses()` + `v_unit_overview` |
| BR7 split donation | `split_donation()` |
| BR8 13-char DIN | `donation_din_format` CHECK + `generate_din()` |
| BR9 shelf life | `product_reference` + `split_donation()` + `refresh_unit_statuses()` |
| BR10 storage temperature | `product_reference` CHECKs + storage location in `split_donation()` |
| BR11 expired | `refresh_unit_statuses()` + `trg_issue_check` |
| BR12 quarantine before disposal | `discard_unit()` + `unit_discard_has_reason` |
| BR13 request fields | CHECKs on `blood_request` + `expire_requests()` |
| BR14 urgency order | `v_request_queue.urgency_rank` |
| BR15 issue once | `issue.unit_id UNIQUE` + `trg_issue_check` |
| BR16 only ready units | `trg_test_status_from_result` | `testing_result` BEFORE INSERT/UPDATE | BR5 | derives `test_status` from `result_value`, so a reactive result can never be stored as merely Completed |
| `trg_issue_check` |
| BR17 72-hour crossmatch | `trg_test_status_from_result` | `testing_result` BEFORE INSERT/UPDATE | BR5 | derives `test_status` from `result_value`, so a reactive result can never be stored as merely Completed |
| `trg_issue_check` |
| BR18 record issuer | `issue.issued_by NOT NULL` + `unit_status_history` |
| BR19 central search | `v_central_inventory` |
| BR20 own stock / transfers | `transfer_unit()` + `trg_issue_check` |
| BR21 donor notification | `v_donor_alerts` (matching only; no messaging) |
| BR22 role-based access | `staff.role` + screen guards (application layer) |
