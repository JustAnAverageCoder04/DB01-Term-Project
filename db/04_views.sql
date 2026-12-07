-- =============================================================================
--  BLOOD BANK MANAGEMENT SYSTEM  ·  CS 341 Database Systems term project
--  ---------------------------------------------------------------------------
--  04_views.sql  —  the shapes the screens read.
--
--  A view is used when the same join or the same calculation is needed by more
--  than one screen: the rule for "is this unit issuable right now" then lives in
--  one place instead of being repeated (and eventually forgotten) in six pages.
--
--  v_unit_overview        one row per unit, with the status it effectively has
--  v_central_inventory    the hospital search: what is available, where
--  v_expiring_units       the "expiring in 7 days" alert list
--  v_donor_eligibility    age + 90-day gap + deferral, in one row (BR1-BR3)
--  v_request_queue        requests with urgency ordering and remaining units
--  v_donor_alerts         donors who match an open urgent request (BR21)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- v_unit_overview
--   blood_unit.current_status is what the database stores. What a person should
--   see is the *effective* status: a unit whose 72-hour screening window has
--   passed is effectively Needs_Retesting even before the sweep runs, and an
--   expired unit is effectively Expired. Computing it here means every screen
--   agrees, and the value cannot be stale.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_unit_overview AS
SELECT
    u.unit_id,
    u.din,
    u.unit_suffix,
    u.din || '-' || u.unit_suffix                              AS unit_label,
    u.product_code,
    pr.component_class,
    u.abo_rh,
    u.volume_ml,
    u.current_status,
    CASE
        WHEN u.current_status IN ('Needs_Testing', 'Ready_for_Issue', 'Needs_Retesting')
             AND u.expiration_date_time <= now()                THEN 'Expired'
        WHEN u.current_status = 'Ready_for_Issue'
             AND u.status_updated_at < now() - interval '72 hours' THEN 'Needs_Retesting'
        ELSE u.current_status
    END                                                         AS effective_status,
    (u.current_status = 'Ready_for_Issue'
     AND u.status_updated_at >= now() - interval '72 hours'
     AND u.expiration_date_time > now())                        AS issuable,
    u.expiration_date_time,
    (u.expiration_date_time::date - current_date)::int          AS days_to_expiry,
    u.status_updated_at,
    u.last_tested_at,
    u.storage_location,
    u.discard_reason,
    f.facility_id,
    f.facility_name,
    f.address                                                   AS facility_address,
    d.donor_id,
    don.full_name                                               AS donor_name,
    don.contact_number                                          AS donor_contact,
    d.collection_date_time
FROM blood_unit u
JOIN product_reference pr ON pr.product_code = u.product_code
JOIN facility        f    ON f.facility_id   = u.current_facility_id
JOIN donation        d    ON d.din           = u.din
JOIN donor           don  ON don.donor_id    = d.donor_id;

COMMENT ON VIEW v_unit_overview IS
    'One row per unit with its effective status and an issuable flag; the single source of truth for the inventory screens.';

-- -----------------------------------------------------------------------------
-- v_central_inventory
--   The centralisation feature (BR19): a hospital searches across every bank at
--   once. Only rows that can actually be issued are aggregated - expired,
--   quarantined, already-issued and 72-hour-expired units are excluded.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_central_inventory AS
SELECT
    u.facility_id,
    u.facility_name,
    u.facility_address,
    u.abo_rh,
    u.product_code,
    u.component_class,
    count(*)::int                 AS units_available,
    min(u.expiration_date_time)   AS earliest_expiry,
    max(u.last_tested_at)         AS last_tested_at
FROM v_unit_overview u
WHERE u.issuable
GROUP BY u.facility_id, u.facility_name, u.facility_address,
         u.abo_rh, u.product_code, u.component_class;

COMMENT ON VIEW v_central_inventory IS
    'Available stock per facility, blood group and component; the H-02 search reads only this (BR19).';

-- -----------------------------------------------------------------------------
-- v_expiring_units
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_expiring_units AS
SELECT u.*
FROM v_unit_overview u
WHERE u.effective_status IN ('Needs_Testing', 'Ready_for_Issue', 'Needs_Retesting')
  AND u.days_to_expiry <= 7
ORDER BY u.expiration_date_time;

COMMENT ON VIEW v_expiring_units IS
    'Units expiring within a week, for the dashboard alert list.';

-- -----------------------------------------------------------------------------
-- v_donor_eligibility
--   BR1 (age 18-65), BR2 (90 days), BR3 (deferral) expressed once, so the donor
--   screen, the bank screen and the alert matching all agree.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_donor_eligibility AS
SELECT
    d.donor_id,
    d.full_name,
    d.date_of_birth,
    d.gender,
    d.abo_rh,
    d.contact_number,
    d.eligibility_status,
    d.deferred_flag,
    d.last_donation_date,
    date_part('year', age(current_date, d.date_of_birth))::int AS age,
    (current_date - d.last_donation_date)::int                 AS days_since_last_donation,
    (d.last_donation_date + 90)::date                          AS next_eligible_date,
    (
        NOT d.deferred_flag
        AND date_part('year', age(current_date, d.date_of_birth)) BETWEEN 18 AND 65
        AND (d.last_donation_date IS NULL OR d.last_donation_date <= current_date - 90)
    )                                                          AS can_donate
FROM donor d;

COMMENT ON VIEW v_donor_eligibility IS
    'Donor with age, days since last donation, next eligible date and a can_donate flag (BR1-BR3).';

-- -----------------------------------------------------------------------------
-- v_request_queue
--   BR14: Emergency before Urgent before Routine; within the same urgency the
--   nearest deadline first. Remaining units are derived from issue.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_request_queue AS
SELECT
    r.request_id,
    r.hospital_id,
    h.hospital_name,
    h.contact_person,
    h.phone                                                   AS hospital_phone,
    r.patient_id,
    p.full_name                                               AS patient_name,
    p.mrn,
    r.required_abo_rh,
    r.requested_product_code,
    pr.component_class,
    r.quantity,
    coalesce(i.issued_units, 0)::int                          AS issued_units,
    greatest(r.quantity - coalesce(i.issued_units, 0), 0)::int AS remaining_units,
    r.urgency,
    CASE r.urgency WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2 ELSE 3 END AS urgency_rank,
    r.request_date,
    r.needed_by,
    r.status,
    (r.needed_by IS NOT NULL AND r.needed_by < now())         AS overdue
FROM blood_request r
JOIN hospital          h  ON h.hospital_id = r.hospital_id
JOIN patient           p  ON p.patient_id  = r.patient_id
JOIN product_reference pr ON pr.product_code = r.requested_product_code
LEFT JOIN (
    SELECT request_id, count(*)::int AS issued_units
    FROM issue
    GROUP BY request_id
) i ON i.request_id = r.request_id;

COMMENT ON VIEW v_request_queue IS
    'Requests with urgency ordering, issued/remaining units and an overdue flag (BR13, BR14).';

-- -----------------------------------------------------------------------------
-- v_donor_alerts
--   BR21: which registered donors should be told about which open request.
--   Matching is by blood group only - the schema has no donor location, so
--   distance-based matching is out of scope (stated in the report).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_donor_alerts AS
SELECT DISTINCT
    e.donor_id,
    e.full_name       AS donor_name,
    e.contact_number,
    e.abo_rh,
    e.days_since_last_donation,
    r.request_id,
    r.urgency,
    r.urgency_rank,
    r.needed_by,
    r.remaining_units,
    r.hospital_name,
    r.status          AS request_status
FROM v_donor_eligibility e
JOIN v_request_queue r
  ON r.required_abo_rh = e.abo_rh
WHERE e.can_donate
  AND r.status IN ('Pending', 'Partially Fulfilled')
  AND r.urgency IN ('Emergency', 'Urgent')
ORDER BY r.urgency_rank, r.needed_by NULLS LAST, donor_name;

COMMENT ON VIEW v_donor_alerts IS
    'Eligible donors who match an open Emergency/Urgent request (BR21). Matching is by blood group.';
