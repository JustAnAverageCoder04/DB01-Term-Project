-- =============================================================================
--  BLOOD BANK MANAGEMENT SYSTEM  Â·  CS 341 Database Systems term project
--  ---------------------------------------------------------------------------
--  02_functions.sql  â€”  stored procedures (PL/pgSQL)
--
--  Run after 01_schema.sql and before 03_triggers.sql.
--
--  Each procedure exists because the rule it enforces needs more than one
--  statement, or needs to be the *only* way a value can change. The table in
--  docs/SQL-GUIDE.md maps every procedure to its business rule.
--
--  A note on the two session settings used below:
--     bloodbank.actor   which staff member caused the change (for the audit)
--     bloodbank.reason  why it changed (for unit_status_history.reason)
--  They are set with set_config(..., true) = valid for the current transaction
--  only, and read by the status-change trigger in 03_triggers.sql.
-- =============================================================================

-- Sequence behind the ISBT-128 donation number (BR8).
CREATE SEQUENCE IF NOT EXISTS din_seq START 1;

-- -----------------------------------------------------------------------------
-- set_ctx(actor, reason)
--   Records who is acting and why, for the trigger that writes the audit trail.
--   Procedures call it immediately before an UPDATE on blood_unit.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_ctx(p_actor INT, p_reason TEXT)
RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    PERFORM set_config('bloodbank.actor',  coalesce(p_actor::text, ''), true);
    PERFORM set_config('bloodbank.reason', coalesce(p_reason, ''),    true);
END $$;

COMMENT ON FUNCTION set_ctx(INT, TEXT) IS
    'Passes "who and why" from a procedure to the status-change trigger (transaction-local).';

-- -----------------------------------------------------------------------------
-- generate_din(facility, collection_time)  ->  BR8
--   13 numeric characters = 3-digit facility + 2-digit year + 8-digit sequence
--     e.g. 0012600000007  = facility 001, year 2026, donation 7
--   Called automatically by the donation trigger when no DIN is supplied.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION generate_din(
    p_facility_id INT,
    p_collection  TIMESTAMPTZ DEFAULT now()
) RETURNS CHAR(13)
LANGUAGE plpgsql AS $$
BEGIN
    RETURN lpad(p_facility_id::text, 3, '0')
        || to_char(p_collection, 'YY')
        || lpad(nextval('din_seq')::text, 8, '0');
END $$;

COMMENT ON FUNCTION generate_din(INT, TIMESTAMPTZ) IS
    'Builds the 13-character ISBT-128 donation number (BR8).';

-- -----------------------------------------------------------------------------
-- split_donation(din, product_codes[], volumes[])  ->  BR7
--   Turns one donation into one blood_unit per component. Each unit gets its
--   own expiry from product_reference.shelf_life_days (BR9) and a storage
--   location from its class (BR10).
--   Returns the number of units created.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION split_donation(
    p_din           CHAR(13),
    p_product_codes VARCHAR(10)[],
    p_volumes       INT[] DEFAULT NULL
) RETURNS INT
LANGUAGE plpgsql AS $$
DECLARE
    v_donation donation%ROWTYPE;
    v_abo      VARCHAR(3);
    v_code     VARCHAR(10);
    v_class    VARCHAR(20);
    v_shelf    INT;
    v_volume   INT;
    v_location VARCHAR(40);
    v_index    INT := 0;
    v_total    INT := coalesce(array_length(p_product_codes, 1), 0);
    v_created  INT := 0;
BEGIN
    SELECT * INTO v_donation FROM donation WHERE din = p_din;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'donation % does not exist', p_din;
    END IF;
    IF v_donation.status <> 'Completed' THEN
        RAISE EXCEPTION 'donation % is "%"; only a completed donation can be split',
            p_din, v_donation.status;
    END IF;
    IF v_total = 0 THEN
        RAISE EXCEPTION 'split_donation needs at least one product code';
    END IF;

    SELECT abo_rh INTO v_abo FROM donor WHERE donor_id = v_donation.donor_id;

    FOREACH v_code IN ARRAY p_product_codes LOOP
        v_index := v_index + 1;

        SELECT component_class, shelf_life_days
          INTO v_class, v_shelf
          FROM product_reference WHERE product_code = v_code;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'unknown product code "%"', v_code;
        END IF;

        v_volume := CASE
            WHEN p_volumes IS NULL OR p_volumes[v_index] IS NULL
                THEN greatest(v_donation.volume_ml / v_total, 1)
            ELSE p_volumes[v_index]
        END;

        v_location := CASE v_class
            WHEN 'Plasma'    THEN 'Freezer -30C'
            WHEN 'Platelets' THEN 'Agitator 22C'
            ELSE                  'Fridge 4C'
        END;

        INSERT INTO blood_unit
            (din, unit_suffix, product_code, abo_rh, volume_ml,
             storage_location, expiration_date_time, current_facility_id)
        VALUES
            (p_din, lpad(v_index::text, 2, '0'), v_code, v_abo, v_volume,
             v_location,
             v_donation.collection_date_time + make_interval(days => v_shelf),
             v_donation.facility_id);

        v_created := v_created + 1;
    END LOOP;

    RETURN v_created;
END $$;

COMMENT ON FUNCTION split_donation(CHAR, VARCHAR[], INT[]) IS
    'Splits one donation into component units with per-product expiry and storage (BR7, BR9, BR10).';

-- -----------------------------------------------------------------------------
-- record_test(unit, test_type, result, technician, status)  ->  BR4/BR5
--   Records a laboratory result against a unit (and therefore its donation).
--   A reactive result is not judged here â€” the trigger in 03_ does that, so the
--   rule holds even if someone inserts into testing_result directly.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION record_test(
    p_unit_id    INT,
    p_test_type  VARCHAR(20),
    p_result     VARCHAR(30),
    p_technician INT,
    p_status     VARCHAR(12) DEFAULT 'Completed'
) RETURNS INT
LANGUAGE plpgsql AS $$
DECLARE
    v_din   CHAR(13);
    v_test  INT;
BEGIN
    SELECT din INTO v_din FROM blood_unit WHERE unit_id = p_unit_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unit % does not exist', p_unit_id;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM staff
                    WHERE staff_id = p_technician AND role IN ('Technician', 'Admin')) THEN
        RAISE EXCEPTION 'staff % is not a laboratory technician', p_technician;
    END IF;

    INSERT INTO testing_result
        (din, unit_id, test_type, result_value, test_status, technician_id)
    VALUES
        (v_din, p_unit_id, p_test_type, p_result, p_status, p_technician)
    RETURNING test_id INTO v_test;

    RETURN v_test;
END $$;

COMMENT ON FUNCTION record_test(INT, VARCHAR, VARCHAR, INT, VARCHAR) IS
    'Records one lab result for a unit; reactive results are handled by trg_test_result (BR4, BR5).';

-- -----------------------------------------------------------------------------
-- mark_ready(unit, by)  ->  BR4 + BR6
--   The only way a unit may become Ready_for_Issue. Refuses when:
--     Â· the unit is not in Needs_Testing / Needs_Retesting
--     Â· the unit is already expired
--     Â· the screening panel is incomplete
--     Â· any screening test is reactive
--   "Complete" = ABO/Rh, HIV, HBV, HCV, Syphilis, Malaria and Antibody Screen,
--   each Completed and non-reactive, recorded against the unit OR its donation.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mark_ready(p_unit_id INT, p_by INT DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    v_unit    blood_unit%ROWTYPE;
    v_missing TEXT;
BEGIN
    SELECT * INTO v_unit FROM blood_unit WHERE unit_id = p_unit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unit % does not exist', p_unit_id;
    END IF;

    IF v_unit.current_status NOT IN ('Needs_Testing', 'Needs_Retesting') THEN
        RAISE EXCEPTION 'unit % is "%"; only a unit that needs testing can be released',
            p_unit_id, v_unit.current_status;
    END IF;

    IF v_unit.expiration_date_time <= now() THEN
        RAISE EXCEPTION 'BR11: unit % expired on % and cannot be released',
            p_unit_id, to_char(v_unit.expiration_date_time, 'YYYY-MM-DD HH24:MI');
    END IF;

    -- which of the required tests are missing?
    SELECT string_agg(required.test_type, ', ' ORDER BY required.test_type)
      INTO v_missing
      FROM (VALUES ('ABO/Rh'), ('HIV'), ('HBV'), ('HCV'),
                   ('Syphilis'), ('Malaria'), ('Antibody Screen')) AS required(test_type)
     WHERE NOT EXISTS (
             SELECT 1 FROM testing_result t
              WHERE (t.unit_id = p_unit_id OR t.din = v_unit.din)
                AND t.test_type = required.test_type
                AND t.test_status = 'Completed'
                AND t.result_value !~* '^(reactive|positive)$'
           );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'BR4: unit % is missing a completed, non-reactive test: %',
            p_unit_id, v_missing;
    END IF;

    IF EXISTS (SELECT 1 FROM testing_result t
                WHERE (t.unit_id = p_unit_id OR t.din = v_unit.din)
                  AND (t.test_status = 'Reactive'
                       OR t.result_value ~* '^(reactive|positive)$')) THEN
        RAISE EXCEPTION 'BR5: unit % has a reactive screening result and stays quarantined', p_unit_id;
    END IF;

    PERFORM set_ctx(p_by, 'All screening tests passed');
    UPDATE blood_unit
       SET current_status = 'Ready_for_Issue'
     WHERE unit_id = p_unit_id;
END $$;

COMMENT ON FUNCTION mark_ready(INT, INT) IS
    'Releases a unit to Ready_for_Issue only when the full screening panel is complete and clean (BR4, BR6).';

-- -----------------------------------------------------------------------------
-- quarantine_unit(unit, reason, by)  ->  BR5 / BR12
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION quarantine_unit(
    p_unit_id INT,
    p_reason  TEXT,
    p_by      INT
) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    v_status VARCHAR(20);
BEGIN
    SELECT current_status INTO v_status FROM blood_unit WHERE unit_id = p_unit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unit % does not exist', p_unit_id;
    END IF;
    IF v_status IN ('Issued', 'Discarded') THEN
        RAISE EXCEPTION 'unit % is "%" and can no longer be quarantined', p_unit_id, v_status;
    END IF;

    PERFORM set_ctx(p_by, coalesce(nullif(trim(p_reason), ''), 'Quarantined'));
    UPDATE blood_unit SET current_status = 'Quarantined' WHERE unit_id = p_unit_id;
END $$;

COMMENT ON FUNCTION quarantine_unit(INT, TEXT, INT) IS
    'Moves a unit to Quarantined and records who and why (BR12).';

-- -----------------------------------------------------------------------------
-- discard_unit(unit, reason, by)  ->  BR12
--   Deliberately refuses a unit that was never quarantined: "must be
--   quarantined before disposal". Expiry is handled by refresh_unit_statuses(),
--   which is the system acting, not a person.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION discard_unit(
    p_unit_id INT,
    p_reason  TEXT,
    p_by      INT
) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    v_status VARCHAR(20);
BEGIN
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
        RAISE EXCEPTION 'BR12: a discard reason is required';
    END IF;

    SELECT current_status INTO v_status FROM blood_unit WHERE unit_id = p_unit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unit % does not exist', p_unit_id;
    END IF;
    IF v_status = 'Discarded' THEN
        RAISE EXCEPTION 'unit % is already discarded', p_unit_id;
    END IF;
    IF v_status <> 'Quarantined' THEN
        RAISE EXCEPTION 'BR12: unit % is "%"; quarantine it before discarding', p_unit_id, v_status;
    END IF;

    PERFORM set_ctx(p_by, p_reason);
    UPDATE blood_unit SET current_status = 'Discarded', discard_reason = p_reason
     WHERE unit_id = p_unit_id;
END $$;

COMMENT ON FUNCTION discard_unit(INT, TEXT, INT) IS
    'Disposes of a quarantined unit with a mandatory reason (BR12).';

-- -----------------------------------------------------------------------------
-- transfer_unit(unit, to_facility, by, reason)  ->  BR20
--   A unit may only change hands through this procedure, which writes the
--   unit_transfer row and moves current_facility_id together.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION transfer_unit(
    p_unit_id     INT,
    p_to_facility INT,
    p_by          INT,
    p_reason      TEXT DEFAULT NULL
) RETURNS INT
LANGUAGE plpgsql AS $$
DECLARE
    v_unit   blood_unit%ROWTYPE;
    v_staff  INT;
    v_id     INT;
BEGIN
    SELECT * INTO v_unit FROM blood_unit WHERE unit_id = p_unit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unit % does not exist', p_unit_id;
    END IF;
    IF v_unit.current_status IN ('Issued', 'Discarded') THEN
        RAISE EXCEPTION 'unit % is "%" and cannot be transferred', p_unit_id, v_unit.current_status;
    END IF;
    IF v_unit.current_facility_id = p_to_facility THEN
        RAISE EXCEPTION 'unit % is already at facility %', p_unit_id, p_to_facility;
    END IF;

    -- the person recording the transfer must work at the facility losing the unit
    SELECT facility_id INTO v_staff FROM staff WHERE staff_id = p_by;
    IF v_staff IS DISTINCT FROM v_unit.current_facility_id THEN
        RAISE EXCEPTION 'BR20: staff % does not work at facility %, which currently holds unit %',
            p_by, v_unit.current_facility_id, p_unit_id;
    END IF;

    INSERT INTO unit_transfer
        (unit_id, from_facility_id, to_facility_id, transferred_by, reason)
    VALUES
        (p_unit_id, v_unit.current_facility_id, p_to_facility, p_by, p_reason)
    RETURNING transfer_id INTO v_id;

    UPDATE blood_unit SET current_facility_id = p_to_facility WHERE unit_id = p_unit_id;

    RETURN v_id;
END $$;

COMMENT ON FUNCTION transfer_unit(INT, INT, INT, TEXT) IS
    'Moves a unit between facilities and records the transfer (BR20).';

-- -----------------------------------------------------------------------------
-- issue_unit(request, unit, sample, crossmatch, issued_by)  ->  BR15-18
--   Thin wrapper: the INSERT is where the rules live, because the BEFORE
--   INSERT trigger on issue validates the unit, the sample, the crossmatch and
--   the facility, and the AFTER INSERT trigger marks the unit issued.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION issue_unit(
    p_request_id  INT,
    p_unit_id     INT,
    p_sample_id   INT,
    p_crossmatch  VARCHAR(12),
    p_issued_by   INT
) RETURNS INT
LANGUAGE plpgsql AS $$
DECLARE
    v_patient INT;
    v_issue   INT;
BEGIN
    SELECT patient_id INTO v_patient FROM blood_request WHERE request_id = p_request_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'request % does not exist', p_request_id;
    END IF;

    INSERT INTO issue (request_id, unit_id, patient_id, sample_id, crossmatch_result, issued_by)
    VALUES (p_request_id, p_unit_id, v_patient, p_sample_id, p_crossmatch, p_issued_by)
    RETURNING issue_id INTO v_issue;

    RETURN v_issue;
END $$;

COMMENT ON FUNCTION issue_unit(INT, INT, INT, VARCHAR, INT) IS
    'Issues a unit against a request; all validation happens in the issue triggers (BR15-18).';

-- -----------------------------------------------------------------------------
-- refresh_unit_statuses()  ->  BR6 + BR11
--   The 72-hour rule (BR6) and expiry (BR11) are time-based, and PostgreSQL has
--   no trigger that fires on the passage of time. So this procedure performs
--   the two sweeps and reports how many units it touched. The application calls
--   it whenever a page loads; the same call can be a scheduled job.
--     Ready_for_Issue older than 72h  ->  Needs_Retesting
--     any live unit past its expiry   ->  Discarded (reason recorded)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION refresh_unit_statuses()
RETURNS TABLE (requeued INT, discarded INT)
LANGUAGE plpgsql AS $$
DECLARE
    v_requeued  INT := 0;
    v_discarded INT := 0;
BEGIN
    PERFORM set_ctx(NULL, 'BR6: 72-hour antibody screening window elapsed');
    UPDATE blood_unit
       SET current_status = 'Needs_Retesting'
     WHERE current_status = 'Ready_for_Issue'
       AND status_updated_at < now() - interval '72 hours';
    GET DIAGNOSTICS v_requeued = ROW_COUNT;

    PERFORM set_ctx(NULL, 'BR11: expired');
    UPDATE blood_unit
       SET current_status = 'Discarded',
           discard_reason = 'Expired on ' || to_char(expiration_date_time, 'YYYY-MM-DD HH24:MI')
     WHERE current_status IN ('Needs_Testing', 'Needs_Retesting', 'Ready_for_Issue')
       AND expiration_date_time <= now();
    GET DIAGNOSTICS v_discarded = ROW_COUNT;

    RETURN QUERY SELECT v_requeued, v_discarded;
END $$;

COMMENT ON FUNCTION refresh_unit_statuses() IS
    'Applies the time-based rules: 72-hour retest (BR6) and expiry (BR11). Returns counts.';

-- -----------------------------------------------------------------------------
-- expire_requests()  ->  BR13
--   A request whose needed_by has passed and which was never fulfilled is
--   marked Expired. Called with refresh_unit_statuses() at page load.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION expire_requests()
RETURNS INT
LANGUAGE plpgsql AS $$
DECLARE
    v_count INT := 0;
BEGIN
    UPDATE blood_request
       SET status = 'Expired'
     WHERE status IN ('Pending', 'Partially Fulfilled')
       AND needed_by IS NOT NULL
       AND needed_by < now();
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END $$;

COMMENT ON FUNCTION expire_requests() IS
    'Expires requests whose deadline passed while still unfulfilled (BR13).';
