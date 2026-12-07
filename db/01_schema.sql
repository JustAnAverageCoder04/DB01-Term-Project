-- =============================================================================
--  BLOOD BANK MANAGEMENT SYSTEM  ·  CS 341 Database Systems term project
--  ---------------------------------------------------------------------------
--  01_schema.sql  —  tables, primary keys, foreign keys, CHECK constraints,
--                    comments and indexes.
--
--  RUN ORDER :  01_schema.sql -> 02_functions.sql -> 03_triggers.sql
--               -> 04_views.sql -> 05_seed.sql
--               (or simply:  npm run db:setup)
--
--  The 14 relations below are the 12 relations of the Milestone 1 relational
--  schema plus two supporting relations:
--     · unit_status_history  — audit trail of every status change  (BR12/BR15/BR18)
--     · unit_transfer        — inter-facility transfers            (BR20)
--  and four columns added to existing relations, each marked  -- +NEW  with the
--  business rule that requires it.
--
--  Entity list
--     facility, staff, donor                       master data
--     product_reference                            ISBT-128 product catalogue
--     hospital, patient, blood_request             the demand side
--     donation, blood_unit, testing_result         the supply side
--     patient_sample, issue                        crossmatch and issue
--     unit_status_history, unit_transfer           audit / movement
--
--  Naming: the report writes Donor_ID, this script writes donor_id — identical
--  once PostgreSQL has folded the identifier to lower case. No quoting needed.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. facility — a blood bank or collection centre.
-- -----------------------------------------------------------------------------
CREATE TABLE facility (
    facility_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    facility_name  VARCHAR(120) NOT NULL UNIQUE,
    address        VARCHAR(255) NOT NULL,
    facility_type  VARCHAR(20)  NOT NULL
        CONSTRAINT facility_type_valid
        CHECK (facility_type IN ('Blood Bank', 'Donation Centre'))
);

COMMENT ON TABLE facility IS
    'Blood bank or donation centre. Every donation, unit and staff member belongs to one.';

-- -----------------------------------------------------------------------------
-- 2. staff — employees. The role column implements BR22 (role-based access).
--    The (staff_id, facility_id) unique key lets donation reference the pair,
--    so a collector can only record a donation at their own facility.
-- -----------------------------------------------------------------------------
CREATE TABLE staff (
    staff_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name   VARCHAR(120) NOT NULL,
    role        VARCHAR(20)  NOT NULL
        CONSTRAINT staff_role_valid
        CHECK (role IN ('Admin', 'Technician', 'Bank Staff')),
    email       VARCHAR(120) NOT NULL UNIQUE,
    phone       VARCHAR(20)  NOT NULL,
    facility_id INT          NOT NULL
        REFERENCES facility (facility_id) ON DELETE RESTRICT,
    CONSTRAINT staff_facility_pair UNIQUE (staff_id, facility_id)
);

COMMENT ON TABLE staff IS
    'Employees: administrator, lab technician and blood-bank staff. Role drives screen access (BR22).';

-- -----------------------------------------------------------------------------
-- 3. donor — BR1 (age is checked by trigger), BR2 (last donation date),
--    BR3 (eligibility status + deferred flag).
--    The two deferral columns must agree; the CHECK makes disagreement
--    impossible, which is cheaper than a trigger.
-- -----------------------------------------------------------------------------
CREATE TABLE donor (
    donor_id           INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name          VARCHAR(120) NOT NULL,
    date_of_birth      DATE         NOT NULL,
    gender             VARCHAR(10)  NOT NULL
        CONSTRAINT donor_gender_valid
        CHECK (gender IN ('Male', 'Female', 'Other')),
    abo_rh             VARCHAR(3)   NOT NULL
        CONSTRAINT donor_abo_rh_valid
        CHECK (abo_rh IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    contact_number     VARCHAR(20)  NOT NULL UNIQUE,
    eligibility_status VARCHAR(25)  NOT NULL DEFAULT 'Eligible'
        CONSTRAINT donor_status_valid
        CHECK (eligibility_status IN ('Eligible', 'Temporarily Deferred', 'Permanently Deferred')),
    deferred_flag      BOOLEAN      NOT NULL DEFAULT FALSE,
    last_donation_date DATE,
    CONSTRAINT donor_deferral_consistent
        CHECK (deferred_flag = (eligibility_status <> 'Eligible')),
    CONSTRAINT donor_birth_sane
        CHECK (date_of_birth > DATE '1900-01-01')
);

COMMENT ON TABLE donor IS
    'Registered donors. eligibility_status/deferred_flag carry BR3; the 90-day gap (BR2) is enforced by trigger on donation.';

-- -----------------------------------------------------------------------------
-- 4. product_reference — the ISBT-128 catalogue: what a unit is, how long it
--    keeps and how it is stored (BR9, BR10).
-- -----------------------------------------------------------------------------
CREATE TABLE product_reference (
    product_code      VARCHAR(10) PRIMARY KEY,
    component_class   VARCHAR(20) NOT NULL
        CONSTRAINT product_class_valid
        CHECK (component_class IN ('Whole Blood', 'Red Cells', 'Plasma', 'Platelets', 'Cryoprecipitate')),
    modifier          VARCHAR(30) NOT NULL DEFAULT 'None',
    shelf_life_days   INT         NOT NULL
        CONSTRAINT product_shelf_life_positive CHECK (shelf_life_days > 0),
    storage_temp_min  NUMERIC(4,1) NOT NULL,
    storage_temp_max  NUMERIC(4,1) NOT NULL,
    CONSTRAINT product_temp_range CHECK (storage_temp_min < storage_temp_max),
    CONSTRAINT product_temp_sane  CHECK (storage_temp_min >= -40 AND storage_temp_max <= 40)
);

COMMENT ON TABLE product_reference IS
    'ISBT-128 product catalogue. Shelf life (BR9) and storage temperatures (BR10) live here, not in application code.';

-- -----------------------------------------------------------------------------
-- 5. hospital — the requesting hospital.
-- -----------------------------------------------------------------------------
CREATE TABLE hospital (
    hospital_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hospital_name  VARCHAR(120) NOT NULL UNIQUE,
    contact_person VARCHAR(120) NOT NULL,
    phone          VARCHAR(20)  NOT NULL,
    email          VARCHAR(120) NOT NULL UNIQUE
);

COMMENT ON TABLE hospital IS 'Hospitals that submit blood requests.';

-- -----------------------------------------------------------------------------
-- 6. patient — the recipient. MRN is unique inside its hospital.
-- -----------------------------------------------------------------------------
CREATE TABLE patient (
    patient_id  INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name   VARCHAR(120) NOT NULL,
    date_of_birth DATE       NOT NULL,
    abo_rh      VARCHAR(3)   NOT NULL
        CONSTRAINT patient_abo_rh_valid
        CHECK (abo_rh IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    hospital_id INT          NOT NULL
        REFERENCES hospital (hospital_id) ON DELETE RESTRICT,
    mrn         VARCHAR(20)  NOT NULL,
    CONSTRAINT patient_mrn_unique UNIQUE (hospital_id, mrn)
);

COMMENT ON TABLE patient IS 'Recipients treated at a hospital; identified by a medical record number (MRN).';

-- -----------------------------------------------------------------------------
-- 7. donation — one collection event (BR4 testing, BR7 split, BR8 DIN).
--    · din 13 digits, generated by a procedure when not supplied.
--    · (staff_id, facility_id) -> staff: the collector must work at the
--      facility the donation is recorded at.
--    -- +NEW  status: 'Scheduled' supports the "schedule an appointment" use
--       case and keeps BR2 counting completed donations only.
-- -----------------------------------------------------------------------------
CREATE TABLE donation (
    din                  CHAR(13)    PRIMARY KEY,
    donor_id             INT         NOT NULL
        REFERENCES donor (donor_id) ON DELETE RESTRICT,
    collection_date_time TIMESTAMPTZ NOT NULL,
    facility_id          INT         NOT NULL
        REFERENCES facility (facility_id) ON DELETE RESTRICT,
    staff_id             INT         NOT NULL,
    donation_type        VARCHAR(20) NOT NULL
        CONSTRAINT donation_type_valid
        CHECK (donation_type IN ('Whole Blood', 'Apheresis')),
    volume_ml            INT         NOT NULL
        CONSTRAINT donation_volume_sane CHECK (volume_ml BETWEEN 200 AND 600),
    container_catalog_no VARCHAR(30) NOT NULL,
    container_lot_no     VARCHAR(30) NOT NULL,
    status               VARCHAR(15) NOT NULL DEFAULT 'Completed'      -- +NEW
        CONSTRAINT donation_status_valid
        CHECK (status IN ('Scheduled', 'Completed', 'Cancelled')),
    CONSTRAINT donation_din_format CHECK (din ~ '^[0-9]{13}$'),
    CONSTRAINT donation_collector_facility
        FOREIGN KEY (staff_id, facility_id)
        REFERENCES staff (staff_id, facility_id) ON DELETE RESTRICT
);

COMMENT ON TABLE donation IS
    'One collection event; PK is the 13-character ISBT-128 DIN (BR8). Splitting the donation into components is done by split_donation() (BR7).';

-- -----------------------------------------------------------------------------
-- 8. blood_unit — one physical bag of one component (BR7). Three statuses are
--    reachable only through a procedure so the rules cannot be bypassed:
--      Needs_Testing   -> Ready_for_Issue   by mark_ready()   (BR4, BR6)
--      Ready_for_Issue -> Needs_Retesting   by refresh_unit_statuses() (BR6)
--      Ready_for_Issue -> Issued            by issue_unit()   (BR15-17)
--
--    -- +NEW current_facility_id : whose shelf the bag is on. Without it,
--       "this bank's inventory" needs donation→facility and transfers are
--       impossible (BR19, BR20).
--    -- +NEW status_updated_at   : the 72-hour clock of BR6 starts here,
--       not at last_tested_at.
-- -----------------------------------------------------------------------------
CREATE TABLE blood_unit (
    unit_id              INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    din                  CHAR(13)    NOT NULL
        REFERENCES donation (din) ON DELETE RESTRICT,
    unit_suffix          VARCHAR(2)  NOT NULL,
    product_code         VARCHAR(10) NOT NULL
        REFERENCES product_reference (product_code) ON DELETE RESTRICT,
    abo_rh               VARCHAR(3)  NOT NULL
        CONSTRAINT unit_abo_rh_valid
        CHECK (abo_rh IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    volume_ml            INT         NOT NULL
        CONSTRAINT unit_volume_sane CHECK (volume_ml > 0),
    storage_location     VARCHAR(40) NOT NULL,
    expiration_date_time TIMESTAMPTZ NOT NULL,
    last_tested_at       TIMESTAMPTZ,
    current_status       VARCHAR(20) NOT NULL DEFAULT 'Needs_Testing'
        CONSTRAINT unit_status_valid
        CHECK (current_status IN ('Needs_Testing', 'Ready_for_Issue', 'Needs_Retesting',
                                  'Quarantined', 'Issued', 'Discarded')),
    discard_reason       TEXT,
    current_facility_id  INT         NOT NULL                              -- +NEW
        REFERENCES facility (facility_id) ON DELETE RESTRICT,
    status_updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),               -- +NEW
    CONSTRAINT unit_suffix_unique UNIQUE (din, unit_suffix),
    -- BR12: a unit may not be disposed of silently.
    CONSTRAINT unit_discard_has_reason
        CHECK (current_status <> 'Discarded' OR discard_reason IS NOT NULL),
    CONSTRAINT unit_expiry_after_collection
        CHECK (expiration_date_time > '2000-01-01')
);

COMMENT ON TABLE blood_unit IS
    'One physical component bag. Status changes are audited in unit_status_history and constrained by triggers (BR6, BR11, BR12, BR15, BR16).';
COMMENT ON COLUMN blood_unit.current_facility_id IS
    'Facility currently holding the unit; changes only through transfer_unit() (BR20).';
COMMENT ON COLUMN blood_unit.status_updated_at IS
    'When current_status last changed. The 72-hour antibody-screening window of BR6 is measured from here.';

-- -----------------------------------------------------------------------------
-- 9. testing_result — BR4 (every donation tested) and BR5 (reactive result
--    quarantines the unit and defers the donor, via trigger).
--    A result is about a donation (DIN) or a specific unit, or both.
-- -----------------------------------------------------------------------------
CREATE TABLE testing_result (
    test_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    din            CHAR(13)
        REFERENCES donation (din) ON DELETE CASCADE,
    unit_id        INT
        REFERENCES blood_unit (unit_id) ON DELETE CASCADE,
    test_type      VARCHAR(20) NOT NULL
        CONSTRAINT test_type_valid
        CHECK (test_type IN ('ABO/Rh', 'HIV', 'HBV', 'HCV', 'Syphilis', 'Malaria', 'Antibody Screen')),
    result_value   VARCHAR(30) NOT NULL,
    test_status    VARCHAR(12) NOT NULL DEFAULT 'Pending'
        CONSTRAINT test_status_valid
        CHECK (test_status IN ('Pending', 'Completed', 'Reactive')),
    test_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    technician_id  INT         NOT NULL
        REFERENCES staff (staff_id) ON DELETE RESTRICT,
    -- a result must belong to something
    CONSTRAINT testing_result_subject CHECK (din IS NOT NULL OR unit_id IS NOT NULL)
);

COMMENT ON TABLE testing_result IS
    'Laboratory results per donation or per unit. A Reactive infectious result is handled by trg_test_reactive (BR5).';

-- -----------------------------------------------------------------------------
-- 10. blood_request — BR13 (type, product, quantity, urgency) and BR14
--     (Emergency > Urgent > Routine, enforced when listing via 04_views).
--     -- +NEW needed_by: the hospital deadline; also lets requests expire.
-- -----------------------------------------------------------------------------
CREATE TABLE blood_request (
    request_id             INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    hospital_id            INT         NOT NULL
        REFERENCES hospital (hospital_id) ON DELETE RESTRICT,
    patient_id             INT         NOT NULL
        REFERENCES patient (patient_id) ON DELETE RESTRICT,
    required_abo_rh        VARCHAR(3)  NOT NULL
        CONSTRAINT request_abo_rh_valid
        CHECK (required_abo_rh IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
    requested_product_code VARCHAR(10) NOT NULL
        REFERENCES product_reference (product_code) ON DELETE RESTRICT,
    quantity               INT         NOT NULL
        CONSTRAINT request_quantity_positive CHECK (quantity > 0),
    urgency                VARCHAR(10) NOT NULL
        CONSTRAINT request_urgency_valid
        CHECK (urgency IN ('Emergency', 'Urgent', 'Routine')),
    request_date           TIMESTAMPTZ NOT NULL DEFAULT now(),
    needed_by              TIMESTAMPTZ,                                    -- +NEW
    status                 VARCHAR(20) NOT NULL DEFAULT 'Pending'
        CONSTRAINT request_status_valid
        CHECK (status IN ('Pending', 'Partially Fulfilled', 'Fulfilled', 'Cancelled', 'Expired')),
    CONSTRAINT request_needed_by_after_request
        CHECK (needed_by IS NULL OR needed_by >= request_date)
);

COMMENT ON TABLE blood_request IS
    'A hospital request for N units of one product. Quantity actually issued is derived from issue, never stored twice.';

-- -----------------------------------------------------------------------------
-- 11. patient_sample — the crossmatch sample (BR17). Crossmatch consent is
--     valid for 72 hours after collection/receipt.
-- -----------------------------------------------------------------------------
CREATE TABLE patient_sample (
    sample_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_id     INT         NOT NULL
        REFERENCES patient (patient_id) ON DELETE RESTRICT,
    request_id     INT         NOT NULL
        REFERENCES blood_request (request_id) ON DELETE CASCADE,
    collected_at   TIMESTAMPTZ NOT NULL,
    received_at    TIMESTAMPTZ,
    testing_status VARCHAR(15) NOT NULL DEFAULT 'Collected'
        CONSTRAINT sample_status_valid
        CHECK (testing_status IN ('Collected', 'Received', 'Crossmatched', 'Rejected')),
    collected_by   INT         NOT NULL
        REFERENCES staff (staff_id) ON DELETE RESTRICT,
    CONSTRAINT sample_received_after_collected
        CHECK (received_at IS NULL OR received_at >= collected_at)
);

COMMENT ON TABLE patient_sample IS
    'Sample drawn from the patient for crossmatching; issue_unit() refuses a sample older than 72 hours (BR17).';

-- -----------------------------------------------------------------------------
-- 12. issue — the bridge between a request and the unit that fulfils it.
--     UNIQUE(unit_id) is the database-level statement of BR15: a unit can be
--     issued at most once, no matter what the application does.
-- -----------------------------------------------------------------------------
CREATE TABLE issue (
    issue_id          INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id        INT         NOT NULL
        REFERENCES blood_request (request_id) ON DELETE RESTRICT,
    unit_id           INT         NOT NULL UNIQUE
        REFERENCES blood_unit (unit_id) ON DELETE RESTRICT,
    patient_id        INT         NOT NULL
        REFERENCES patient (patient_id) ON DELETE RESTRICT,
    sample_id         INT         NOT NULL
        REFERENCES patient_sample (sample_id) ON DELETE RESTRICT,
    crossmatch_result VARCHAR(12) NOT NULL
        CONSTRAINT issue_crossmatch_valid
        CHECK (crossmatch_result IN ('Compatible', 'Incompatible')),
    issued_by         INT         NOT NULL
        REFERENCES staff (staff_id) ON DELETE RESTRICT,
    issue_timestamp   TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE issue IS
    'One unit handed to one patient against one request, with the sample used (BR18). UNIQUE(unit_id) enforces BR15.';

-- -----------------------------------------------------------------------------
-- 13. unit_status_history  (+NEW table, different from original ERD) — every status change, written by trigger.
--     Answers "who discarded this unit and when" (BR12) and makes the 72-hour
--     transition of BR6 visible instead of silent.
-- -----------------------------------------------------------------------------
CREATE TABLE unit_status_history (
    history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    unit_id    INT         NOT NULL
        REFERENCES blood_unit (unit_id) ON DELETE CASCADE,
    old_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL
        CONSTRAINT history_status_valid
        CHECK (new_status IN ('Needs_Testing', 'Ready_for_Issue', 'Needs_Retesting',
                              'Quarantined', 'Issued', 'Discarded')),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    changed_by INT
        REFERENCES staff (staff_id) ON DELETE SET NULL,
    reason     TEXT
);

COMMENT ON TABLE unit_status_history IS
    'Append-only audit of blood_unit.current_status. changed_by is NULL when a trigger (not a person) made the change.';

-- -----------------------------------------------------------------------------
-- 14. unit_transfer  (+NEW) — BR20: a facility may only issue from its own
--     inventory, unless a transfer is explicitly recorded.
-- -----------------------------------------------------------------------------
CREATE TABLE unit_transfer (
    transfer_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    unit_id          INT         NOT NULL
        REFERENCES blood_unit (unit_id) ON DELETE CASCADE,
    from_facility_id INT         NOT NULL
        REFERENCES facility (facility_id) ON DELETE RESTRICT,
    to_facility_id   INT         NOT NULL
        REFERENCES facility (facility_id) ON DELETE RESTRICT,
    transferred_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    transferred_by   INT         NOT NULL
        REFERENCES staff (staff_id) ON DELETE RESTRICT,
    reason           TEXT,
    CONSTRAINT transfer_distinct_facilities
        CHECK (from_facility_id <> to_facility_id)
);

COMMENT ON TABLE unit_transfer IS
    'Movement of a unit between facilities; the only way blood_unit.current_facility_id may change (BR20).';

-- =============================================================================
--  INDEXES
--  Each one exists to make a specific screen fast; named after that use.
-- =============================================================================

-- donor history screen: a donor's donations, newest first
CREATE INDEX idx_donation_donor ON donation (donor_id, collection_date_time DESC);

-- unit detail: find the units of a donation
CREATE INDEX idx_unit_din ON blood_unit (din);

-- central inventory search (hospital screen): facility + group + component + status
CREATE INDEX idx_unit_inventory
    ON blood_unit (current_facility_id, product_code, abo_rh, current_status);

-- "expiring soon" alert list
CREATE INDEX idx_unit_expiry
    ON blood_unit (expiration_date_time)
    WHERE current_status IN ('Needs_Testing', 'Ready_for_Issue', 'Needs_Retesting');

-- lab worklist: tests on a unit, and tests on a donation
CREATE INDEX idx_test_unit ON testing_result (unit_id);
CREATE INDEX idx_test_din  ON testing_result (din);

-- hospital request queue, ordered by urgency then deadline (BR14)
CREATE INDEX idx_request_queue ON blood_request (status, urgency, needed_by);

-- "my requests" screen
CREATE INDEX idx_request_hospital ON blood_request (hospital_id, request_date DESC);

-- request detail: units issued against it
CREATE INDEX idx_issue_request ON issue (request_id);

-- request detail: samples taken for it
CREATE INDEX idx_sample_request ON patient_sample (request_id);

-- unit timeline
CREATE INDEX idx_history_unit ON unit_status_history (unit_id, changed_at DESC);

-- transfer history
CREATE INDEX idx_transfer_unit ON unit_transfer (unit_id, transferred_at DESC);
