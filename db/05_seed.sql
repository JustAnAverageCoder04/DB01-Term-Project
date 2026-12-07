-- =============================================================================
--  BLOOD BANK MANAGEMENT SYSTEM  ·  CS 341 Database Systems term project
--  ---------------------------------------------------------------------------
--  05_seed.sql  —  demo data.
--
--  Run last (npm run db:setup runs it automatically).
--  TRUNCATE ... RESTART IDENTITY at the top makes this file re-runnable on an
--  existing database: `npm run db:seed` gives you the same demo state again.
--
--  The data is chosen so that every screen has something to show AND every
--  business rule has a visible example:
--     · an underage donor exists but has never donated          (BR1)
--     · each donor has at most one completed donation           (BR2)
--     · Usman is deferred by a reactive HIV result              (BR3, BR5)
--     · one unit is still Needs_Testing, one is quarantined     (BR4, BR12)
--     · one Ready unit is backdated 80 hours -> Needs_Retesting (BR6)
--     · one platelet unit has expired -> discarded by refresh   (BR9, BR11)
--     · a donation is scheduled for next week                   (BR8)
--     · requests in all three urgency classes, one overdue      (BR13, BR14)
--     · one request is partially fulfilled by a real issue      (BR15-18)
--     · one unit is transferred from facility 1 to facility 2   (BR20)
-- =============================================================================

TRUNCATE facility, staff, donor, product_reference, hospital, patient,
         donation, blood_unit, testing_result, blood_request, patient_sample,
         issue, unit_status_history, unit_transfer
    RESTART IDENTITY CASCADE;

-- ---------------------------------------------------------------------------
-- facilities and staff
-- ---------------------------------------------------------------------------
INSERT INTO facility (facility_name, address, facility_type) VALUES
    ('Karachi Blood Bank',           'Saddar, Karachi',  'Blood Bank'),
    ('Clifton Community Blood Bank', 'Clifton, Karachi', 'Donation Centre');

INSERT INTO staff (full_name, role, email, phone, facility_id)
SELECT v.full_name, v.role, v.email, v.phone, f.facility_id
FROM (VALUES
    ('Wasl Administrator',  'Admin',      'admin@karachi.bb',   '0300-0000001', 'Karachi Blood Bank'),
    ('Dr. Sana Ahmed',      'Technician', 'sana@karachi.bb',    '0300-0000002', 'Karachi Blood Bank'),
    ('Bilal Khan',          'Bank Staff', 'bilal@karachi.bb',   '0300-0000003', 'Karachi Blood Bank'),
    ('Ayesha Siddiqui',     'Technician', 'ayesha@clifton.bb',  '0300-0000004', 'Clifton Community Blood Bank'),
    ('Omar Farooq',         'Bank Staff', 'omar@clifton.bb',    '0300-0000005', 'Clifton Community Blood Bank')
) AS v(full_name, role, email, phone, facility_name)
JOIN facility f ON f.facility_name = v.facility_name;

-- ---------------------------------------------------------------------------
-- ISBT-128 style product catalogue (BR9, BR10)
-- ---------------------------------------------------------------------------
INSERT INTO product_reference
    (product_code, component_class, modifier, shelf_life_days, storage_temp_min, storage_temp_max) VALUES
    ('E0001', 'Red Cells',  'None',  42,   2.0,   6.0),   -- 42 days, 2-6 C
    ('E0002', 'Platelets',  'None',   5,  20.0,  24.0),   -- 5 days, 20-24 C with agitation
    ('E0003', 'Plasma',     'None', 365, -30.0, -18.0),   -- 1 year, frozen
    ('E0004', 'Whole Blood','None',  35,   2.0,   6.0);   -- 35 days, 2-6 C

-- ---------------------------------------------------------------------------
-- donors (last_donation_date is filled in by the donation trigger)
-- ---------------------------------------------------------------------------
INSERT INTO donor (full_name, date_of_birth, gender, abo_rh, contact_number) VALUES
    ('Ali Raza',      '1995-03-14', 'Male',   'O+',  '0300-1111111'),
    ('Fatima Noor',   '1992-07-22', 'Female', 'A+',  '0300-2222222'),
    ('Hasan Ali',     '1988-11-02', 'Male',   'B+',  '0300-3333333'),
    ('Zainab Khan',   '1999-01-30', 'Female', 'AB+', '0300-4444444'),
    ('Usman Tariq',   '1985-05-19', 'Male',   'O-',  '0300-5555555'),
    ('Maryam Iqbal',  '2000-09-08', 'Female', 'A-',  '0300-6666666'),
    ('Ahmed Shah',    '1970-12-01', 'Male',   'B-',  '0300-7777777'),
    ('Imran Qureshi', '1993-02-18', 'Male',   'O+',  '0300-9999991'),  -- never donated: eligible
    ('Hira Shah',     '1997-10-09', 'Female', 'B+',  '0300-9999992'),  -- never donated: eligible
    ('Danish Ali',    '1991-06-27', 'Male',   'A+',  '0300-9999993'),  -- never donated: eligible
    ('Junaid Malik',  '1994-08-03', 'Male',   'O+',  '0300-9999994'),  -- donates in the seed below
    ('Sana Malik',    '2010-06-15', 'Female', 'O+',  '0300-8888888');  -- 16 years old: BR1

-- ---------------------------------------------------------------------------
-- donations (DIN = 3-digit facility + YY + 8-digit sequence, BR8)
--   the collector is always staff of the facility the donation belongs to
-- ---------------------------------------------------------------------------
INSERT INTO donation (din, donor_id, collection_date_time, facility_id, staff_id,
                      donation_type, volume_ml, container_catalog_no, container_lot_no, status)
SELECT v.din, d.donor_id, now() - (v.days_ago::int || ' days')::interval,
       f.facility_id, s.staff_id, 'Whole Blood', v.volume::int, 'MACO-4R', v.lot, v.status
FROM (VALUES
    ('0012600000001', 'O+',  '0300-1111111',  20, 450, 'LOT-2026-01', 'Completed', 'Karachi Blood Bank'),
    ('0012600000002', 'A+',  '0300-2222222',  40, 450, 'LOT-2026-02', 'Completed', 'Karachi Blood Bank'),
    ('0012600000003', 'B+',  '0300-3333333',  20, 450, 'LOT-2026-03', 'Completed', 'Karachi Blood Bank'),
    ('0012600000004', 'O-',  '0300-5555555',  10, 500, 'LOT-2026-04', 'Completed', 'Karachi Blood Bank'),
    ('0012600000005', 'A-',  '0300-6666666',  15, 450, 'LOT-2026-05', 'Completed', 'Clifton Community Blood Bank'),
    ('0012600000006', 'B-',  '0300-7777777',  30, 450, 'LOT-2026-06', 'Completed', 'Clifton Community Blood Bank'),
    ('0012600000007', 'O+',  '0300-1111111',  -5, 450, 'LOT-2026-07', 'Scheduled', 'Karachi Blood Bank'),
    -- a second O+ red-cell unit, left in stock so the "issue a unit" demo has stock
    ('0012600000008', 'O+',  '0300-9999994',  25, 450, 'LOT-2026-08', 'Completed', 'Karachi Blood Bank')
) AS v(din, abo_rh, phone, days_ago, volume, lot, status, facility_name)
JOIN donor    d ON d.contact_number = v.phone
JOIN facility f ON f.facility_name   = v.facility_name
JOIN staff    s ON s.facility_id = f.facility_id AND s.role = 'Bank Staff';

-- ---------------------------------------------------------------------------
-- the seed writes DINs by hand, so move the generator sequence past them.
-- Without this the next donation tries to reuse 0012600000001 and fails on the
-- primary key.
-- ---------------------------------------------------------------------------
SELECT setval('din_seq', (SELECT max(right(din, 8)::bigint) FROM donation));

-- ---------------------------------------------------------------------------
-- split the donations into components through the procedure (BR7, BR9)
-- ---------------------------------------------------------------------------
SELECT split_donation('0012600000001', ARRAY['E0001','E0003']);  -- red cells + plasma
SELECT split_donation('0012600000002', ARRAY['E0001','E0002']);  -- red cells + platelets (expired)
SELECT split_donation('0012600000003', ARRAY['E0004']);          -- whole blood
SELECT split_donation('0012600000004', ARRAY['E0001','E0003']);  -- red cells + plasma
SELECT split_donation('0012600000005', ARRAY['E0001']);          -- red cells
SELECT split_donation('0012600000006', ARRAY['E0001']);          -- red cells
SELECT split_donation('0012600000008', ARRAY['E0001','E0003']);  -- red cells + plasma (demo stock)

-- ---------------------------------------------------------------------------
-- screening panel for the units we want to release: the two units of D1 and
-- the red cells of D2. One row per test, recorded on the unit (BR4).
-- ---------------------------------------------------------------------------
INSERT INTO testing_result (din, unit_id, test_type, result_value, test_status, test_timestamp, technician_id)
SELECT u.din, u.unit_id, t.test_type,
       CASE WHEN t.test_type = 'ABO/Rh' THEN u.abo_rh ELSE 'Negative' END,
       'Completed', now() - interval '3 days',
       (SELECT s.staff_id FROM staff s
         WHERE s.role = 'Technician' AND s.facility_id = u.current_facility_id LIMIT 1)
FROM blood_unit u
CROSS JOIN (VALUES ('ABO/Rh'), ('HIV'), ('HBV'), ('HCV'),
                   ('Syphilis'), ('Malaria'), ('Antibody Screen')) AS t(test_type)
WHERE u.din IN ('0012600000001', '0012600000003', '0012600000005', '0012600000006', '0012600000008')
   OR (u.din = '0012600000002' AND u.unit_suffix = '01');

-- BR5: a reactive HIV result on one unit of D4. The trigger quarantines the
-- unit and defers the donor; this statement does not write either of those.
INSERT INTO testing_result (din, unit_id, test_type, result_value, test_status, technician_id)
SELECT '0012600000004', u.unit_id, 'HIV', 'Reactive', 'Reactive',
       (SELECT staff_id FROM staff WHERE email = 'sana@karachi.bb')
FROM blood_unit u
WHERE u.din = '0012600000004' AND u.unit_suffix = '01';

-- ---------------------------------------------------------------------------
-- release the fully screened units (BR4, BR6)
-- ---------------------------------------------------------------------------
SELECT mark_ready(u.unit_id,
                  (SELECT s.staff_id FROM staff s
                    WHERE s.role = 'Technician' AND s.facility_id = u.current_facility_id LIMIT 1))
FROM blood_unit u
WHERE u.din IN ('0012600000001', '0012600000003', '0012600000005', '0012600000006', '0012600000008');

SELECT mark_ready(unit_id, (SELECT staff_id FROM staff WHERE email = 'sana@karachi.bb'))
FROM blood_unit WHERE din = '0012600000002' AND unit_suffix = '01';

-- make the 72-hour rule visible: this unit was released 80 hours ago, so
-- refresh_unit_statuses() must requeue it (BR6)
UPDATE blood_unit
   SET status_updated_at = now() - interval '80 hours'
 WHERE din = '0012600000002' AND unit_suffix = '01';

-- ---------------------------------------------------------------------------
-- hospitals, patients, requests
-- ---------------------------------------------------------------------------
INSERT INTO hospital (hospital_name, contact_person, phone, email) VALUES
    ('Aga Khan University Hospital',     'Dr. Imran Sheikh', '021-34864000', 'bloodbank@aku.edu'),
    ('Jinnah Postgraduate Medical Centre','Dr. Nadia Hussain','021-99201300', 'requests@jpmc.edu.pk');

INSERT INTO patient (full_name, date_of_birth, abo_rh, hospital_id, mrn)
SELECT v.full_name, v.dob::date, v.abo_rh, h.hospital_id, v.mrn
FROM (VALUES
    ('Kamran Yousuf',  '1978-04-11', 'O+',  'MRN-1001', 'Aga Khan University Hospital'),
    ('Nadia Aslam',    '1990-08-25', 'A+',  'MRN-1002', 'Aga Khan University Hospital'),
    ('Rehan Butt',     '1965-02-17', 'B+',  'MRN-2001', 'Jinnah Postgraduate Medical Centre'),
    ('Sadia Rehman',   '2001-12-05', 'AB+', 'MRN-2002', 'Jinnah Postgraduate Medical Centre')
) AS v(full_name, dob, abo_rh, mrn, hospital_name)
JOIN hospital h ON h.hospital_name = v.hospital_name;

INSERT INTO blood_request
    (hospital_id, patient_id, required_abo_rh, requested_product_code,
     quantity, urgency, request_date, needed_by, status)
SELECT h.hospital_id, p.patient_id, v.abo_rh, v.product_code, v.quantity::int, v.urgency,
       now() - interval '1 day', now() + (v.needed_in::int || ' hours')::interval, 'Pending'
FROM (VALUES
    ('Aga Khan University Hospital',      'MRN-1001', 'O+', 'E0001', 2, 'Emergency',  6),
    ('Aga Khan University Hospital',      'MRN-1002', 'A+', 'E0001', 1, 'Urgent',    48),
    ('Jinnah Postgraduate Medical Centre','MRN-2001', 'B+', 'E0004', 1, 'Routine',  120),
    -- overdue on purpose: expire_requests() will mark it Expired (BR13)
    ('Aga Khan University Hospital',      'MRN-1001', 'O+', 'E0002', 1, 'Urgent',    -2)
) AS v(hospital_name, mrn, abo_rh, product_code, quantity, urgency, needed_in)
JOIN hospital h ON h.hospital_name = v.hospital_name
JOIN patient  p ON p.hospital_id = h.hospital_id AND p.mrn = v.mrn;

-- crossmatch samples for the two Aga Khan requests
INSERT INTO patient_sample (patient_id, request_id, collected_at, received_at, testing_status, collected_by)
SELECT r.patient_id, r.request_id, now() - interval '2 hours', now() - interval '1 hour',
       'Received', (SELECT staff_id FROM staff WHERE email = 'sana@karachi.bb')
FROM blood_request r
JOIN hospital h ON h.hospital_id = r.hospital_id
WHERE h.hospital_name = 'Aga Khan University Hospital'
  AND r.urgency IN ('Emergency', 'Urgent')
  AND r.status = 'Pending';

-- ---------------------------------------------------------------------------
-- issue one O+ red-cell unit against the emergency request (BR15-18).
-- The trigger refuses it unless every condition holds, then marks the unit
-- Issued and moves the request to Partially Fulfilled.
-- ---------------------------------------------------------------------------
SELECT issue_unit(
    (SELECT request_id FROM blood_request WHERE urgency = 'Emergency' LIMIT 1),
    (SELECT unit_id FROM blood_unit WHERE din = '0012600000001' AND unit_suffix = '01'),
    (SELECT ps.sample_id
       FROM patient_sample ps
       JOIN blood_request r ON r.request_id = ps.request_id
      WHERE r.urgency = 'Emergency' LIMIT 1),
    'Compatible',
    (SELECT staff_id FROM staff WHERE email = 'bilal@karachi.bb')
);

-- ---------------------------------------------------------------------------
-- transfer one unit from Karachi Blood Bank to the Clifton bank (BR20)
-- ---------------------------------------------------------------------------
SELECT transfer_unit(
    (SELECT unit_id FROM blood_unit WHERE din = '0012600000003'),
    2,
    (SELECT staff_id FROM staff WHERE email = 'bilal@karachi.bb'),
    'Stock balancing: Clifton had no B+ whole blood'
);

-- ---------------------------------------------------------------------------
-- apply the time-based rules:
--    · the 80-hour-old Ready unit becomes Needs_Retesting      (BR6)
--    · the platelets collected 40 days ago are discarded       (BR9, BR11)
-- ---------------------------------------------------------------------------
SELECT * FROM refresh_unit_statuses();

-- and expire the request whose deadline has passed (BR13)
SELECT expire_requests();
