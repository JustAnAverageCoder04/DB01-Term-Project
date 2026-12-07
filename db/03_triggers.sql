-- =============================================================================
--  BLOOD BANK MANAGEMENT SYSTEM  Â·  CS 341 Database Systems term project
--  ---------------------------------------------------------------------------
--  03_triggers.sql  â€”  the rules that must hold no matter which code path
--                      writes the row.
--
--  A trigger is used (instead of a procedure) when the rule has to hold even
--  for a manual INSERT in psql. A CHECK constraint is used instead when the
--  rule can be expressed per-row without reading other tables or the clock.
--
--     donation      : BR1 age, BR2 90-day gap, BR3 deferral, BR8 DIN
--     blood_unit    : defaults (ABO, expiry, location), status audit, terminal states
--     testing_result: BR4 last-tested stamp, BR5 reactive -> quarantine + defer
--     issue         : BR11 expiry, BR15 once, BR16 ready, BR17 72h crossmatch,
--                     BR18 recorded issuer, BR20 own stock
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. donation â€” the eligibility gate.
--    BEFORE INSERT OR UPDATE so moving a "Scheduled" donation to "Completed"
--    is checked as well.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_donation_check() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_donor donor%ROWTYPE;
    v_age   INT;
BEGIN
    IF NEW.status IS NULL THEN
        NEW.status := 'Completed';
    END IF;

    -- BR8: a DIN is required and must be generated, never hand-typed
    IF NEW.din IS NULL THEN
        NEW.din := generate_din(NEW.facility_id, NEW.collection_date_time);
    END IF;

    -- a scheduled donation is in the future; a completed one is not
    IF NEW.status = 'Scheduled' AND NEW.collection_date_time < now() - interval '1 day' THEN
        RAISE EXCEPTION 'BR13: a scheduled donation cannot be dated in the past';
    END IF;
    IF NEW.status = 'Completed' AND NEW.collection_date_time > now() + interval '1 hour' THEN
        RAISE EXCEPTION 'a completed donation cannot be dated in the future';
    END IF;

    SELECT * INTO v_donor FROM donor WHERE donor_id = NEW.donor_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'donor % does not exist', NEW.donor_id;
    END IF;

    IF NEW.status = 'Completed' THEN
        -- BR1: 18-65 years old on the day of donation
        v_age := date_part('year', age(NEW.collection_date_time::date, v_donor.date_of_birth))::int;
        IF v_age < 18 OR v_age > 65 THEN
            RAISE EXCEPTION 'BR1: donor % is % years old; donors must be between 18 and 65',
                v_donor.donor_id, v_age;
        END IF;

        -- BR3: a deferred donor may not donate
        IF v_donor.deferred_flag THEN
            RAISE EXCEPTION 'BR3: donor % is deferred (%) and cannot donate',
                v_donor.donor_id, v_donor.eligibility_status;
        END IF;

        -- BR2: at least 90 days since the last completed donation
        IF v_donor.last_donation_date IS NOT NULL
           AND v_donor.last_donation_date > (NEW.collection_date_time::date - 90) THEN
            RAISE EXCEPTION 'BR2: donor % last donated on %; the next donation is allowed from %',
                v_donor.donor_id, v_donor.last_donation_date,
                (v_donor.last_donation_date + 90);
        END IF;
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_donation_check
    BEFORE INSERT OR UPDATE OF donor_id, collection_date_time, status
    ON donation
    FOR EACH ROW EXECUTE FUNCTION trg_donation_check();

COMMENT ON TRIGGER trg_donation_check ON donation IS
    'Enforces BR1 (age), BR2 (90-day gap), BR3 (deferral) and BR8 (DIN generation).';

-- -----------------------------------------------------------------------------
-- 2. donation â€” after a completed donation, remember the date on the donor.
--    This is what makes BR2 work on the *next* donation.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_donation_recorded() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status = 'Completed' THEN
        UPDATE donor
           SET last_donation_date = NEW.collection_date_time::date
         WHERE donor_id = NEW.donor_id
           AND (last_donation_date IS NULL
                OR last_donation_date < NEW.collection_date_time::date);
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_donation_recorded
    AFTER INSERT OR UPDATE OF status
    ON donation
    FOR EACH ROW EXECUTE FUNCTION trg_donation_recorded();

COMMENT ON TRIGGER trg_donation_recorded ON donation IS
    'Writes donor.last_donation_date after a completed donation, so BR2 has a value to check.';

-- -----------------------------------------------------------------------------
-- 3. blood_unit â€” fill in what can be derived, so an INSERT only has to supply
--    the things that are genuinely new (donation, product, volume).
--      ABO/Rh      from the donor                     (never hand-typed)
--      expiry      collection + product shelf life    (BR9)
--      facility    the collecting facility            (BR19)
--      suffix      "01", "02", ... within a donation
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_unit_defaults() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_donation donation%ROWTYPE;
    v_shelf    INT;
    v_abo      VARCHAR(3);
    v_next     INT;
BEGIN
    SELECT * INTO v_donation FROM donation WHERE din = NEW.din;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'donation % does not exist', NEW.din;
    END IF;

    SELECT shelf_life_days INTO v_shelf
      FROM product_reference WHERE product_code = NEW.product_code;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unknown product code "%"', NEW.product_code;
    END IF;

    IF NEW.current_facility_id IS NULL THEN
        NEW.current_facility_id := v_donation.facility_id;
    END IF;

    IF NEW.abo_rh IS NULL THEN
        SELECT abo_rh INTO v_abo FROM donor WHERE donor_id = v_donation.donor_id;
        NEW.abo_rh := v_abo;
    END IF;

    IF NEW.expiration_date_time IS NULL THEN
        NEW.expiration_date_time :=
            v_donation.collection_date_time + make_interval(days => v_shelf);
    END IF;

    IF NEW.storage_location IS NULL THEN
        NEW.storage_location := 'Main Store';
    END IF;

    IF NEW.volume_ml IS NULL THEN
        NEW.volume_ml := v_donation.volume_ml;
    END IF;

    IF NEW.unit_suffix IS NULL THEN
        SELECT count(*) + 1 INTO v_next FROM blood_unit WHERE din = NEW.din;
        NEW.unit_suffix := lpad(v_next::text, 2, '0');
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_unit_defaults
    BEFORE INSERT ON blood_unit
    FOR EACH ROW EXECUTE FUNCTION trg_unit_defaults();

COMMENT ON TRIGGER trg_unit_defaults ON blood_unit IS
    'Derives ABO/Rh from the donor, expiry from the product shelf life and facility from the donation (BR9, BR19).';

-- -----------------------------------------------------------------------------
-- 4. blood_unit â€” status changes are audited and terminal states are final.
--    This single trigger produces the unit_status_history rows used by the
--    "unit timeline" screen and by BR12/BR15/BR18.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_unit_status_change() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_actor  INT;
    v_reason TEXT;
BEGIN
    IF NEW.current_status IS DISTINCT FROM OLD.current_status THEN

        -- BR15: once issued or discarded, a unit's status is final
        IF OLD.current_status IN ('Issued', 'Discarded') THEN
            RAISE EXCEPTION 'unit % is "%" and its status can no longer change',
                OLD.unit_id, OLD.current_status;
        END IF;

        v_actor  := NULLIF(current_setting('bloodbank.actor',  true), '')::int;
        v_reason := NULLIF(current_setting('bloodbank.reason', true), '');

        NEW.status_updated_at := now();

        INSERT INTO unit_status_history
            (unit_id, old_status, new_status, changed_at, changed_by, reason)
        VALUES
            (NEW.unit_id, OLD.current_status, NEW.current_status, now(), v_actor, v_reason);
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_unit_status_change
    BEFORE UPDATE OF current_status
    ON blood_unit
    FOR EACH ROW EXECUTE FUNCTION trg_unit_status_change();

COMMENT ON TRIGGER trg_unit_status_change ON blood_unit IS
    'Audits every status change and freezes issued/discarded units (BR12, BR15, BR18). The 72h clock starts here (BR6).';

-- -----------------------------------------------------------------------------
-- 5. testing_result â€” BR4 stamp, BR5 consequence.
--    A reactive infectious result quarantines the unit (if there is one) and
--    defers the donor. Doing it here means the rule holds even if the result is
--    inserted by hand from psql, not through record_test().
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_test_result() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_din   CHAR(13);
    v_donor INT;
BEGIN
    -- BR4: the unit knows when it was last screened, whatever the result
    IF NEW.unit_id IS NOT NULL THEN
        UPDATE blood_unit
           SET last_tested_at = NEW.test_timestamp
         WHERE unit_id = NEW.unit_id;
    END IF;

    IF NEW.test_status = 'Reactive' THEN
        v_din := NEW.din;
        IF v_din IS NULL AND NEW.unit_id IS NOT NULL THEN
            SELECT din INTO v_din FROM blood_unit WHERE unit_id = NEW.unit_id;
        END IF;
        SELECT donor_id INTO v_donor FROM donation WHERE din = v_din;

        -- BR5: quarantine the unit
        IF NEW.unit_id IS NOT NULL THEN
            PERFORM set_ctx(NULL, 'BR5: reactive ' || NEW.test_type || ' result');
            UPDATE blood_unit
               SET current_status = 'Quarantined'
             WHERE unit_id = NEW.unit_id
               AND current_status NOT IN ('Issued', 'Discarded');
        END IF;

        -- BR5: defer the donor
        IF v_donor IS NOT NULL THEN
            UPDATE donor
               SET deferred_flag = TRUE,
                   eligibility_status = 'Temporarily Deferred'
             WHERE donor_id = v_donor
               AND eligibility_status = 'Eligible';
        END IF;
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_test_result
    AFTER INSERT OR UPDATE OF test_status, result_value
    ON testing_result
    FOR EACH ROW EXECUTE FUNCTION trg_test_result();

COMMENT ON TRIGGER trg_test_result ON testing_result IS
    'Stamps last_tested_at (BR4) and reacts to a reactive result by quarantining the unit and deferring the donor (BR5).';

-- -----------------------------------------------------------------------------
-- 6. issue â€” every condition that must hold before a unit leaves the bank.
--    Refusing here (rather than only in the form) is what makes BR11/15/16/17
--    and BR20 true statements about the data.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_issue_check() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_unit    blood_unit%ROWTYPE;
    v_request blood_request%ROWTYPE;
    v_sample  patient_sample%ROWTYPE;
    v_age     interval;
BEGIN
    SELECT * INTO v_unit FROM blood_unit WHERE unit_id = NEW.unit_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'unit % does not exist', NEW.unit_id;
    END IF;

    SELECT * INTO v_request FROM blood_request WHERE request_id = NEW.request_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'request % does not exist', NEW.request_id;
    END IF;

    SELECT * INTO v_sample FROM patient_sample WHERE sample_id = NEW.sample_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'sample % does not exist', NEW.sample_id;
    END IF;

    -- BR15/16: only an unissued, ready unit
    IF v_unit.current_status = 'Issued' THEN
        RAISE EXCEPTION 'BR15: unit % has already been issued', v_unit.unit_id;
    END IF;
    IF v_unit.current_status <> 'Ready_for_Issue' THEN
        RAISE EXCEPTION 'BR16: unit % is "%"; only a Ready_for_Issue unit can be issued',
            v_unit.unit_id, v_unit.current_status;
    END IF;

    -- BR11: not expired
    IF v_unit.expiration_date_time <= now() THEN
        RAISE EXCEPTION 'BR11: unit % expired on % and cannot be issued',
            v_unit.unit_id, to_char(v_unit.expiration_date_time, 'YYYY-MM-DD HH24:MI');
    END IF;

    -- request must still be open
    IF v_request.status NOT IN ('Pending', 'Partially Fulfilled') THEN
        RAISE EXCEPTION 'request % is "%" and cannot receive units',
            v_request.request_id, v_request.status;
    END IF;

    -- group and component must match what was requested
    IF v_unit.abo_rh <> v_request.required_abo_rh THEN
        RAISE EXCEPTION 'unit % is % but the request asks for %',
            v_unit.unit_id, v_unit.abo_rh, v_request.required_abo_rh;
    END IF;
    IF v_unit.product_code <> v_request.requested_product_code THEN
        RAISE EXCEPTION 'unit % is product % but the request asks for %',
            v_unit.unit_id, v_unit.product_code, v_request.requested_product_code;
    END IF;

    -- BR17: compatible crossmatch, on a sample that belongs to this request and
    -- is not older than 72 hours
    IF NEW.crossmatch_result <> 'Compatible' THEN
        RAISE EXCEPTION 'BR17: crossmatch result is "%"; an incompatible unit cannot be issued',
            NEW.crossmatch_result;
    END IF;
    IF v_sample.request_id <> v_request.request_id THEN
        RAISE EXCEPTION 'sample % belongs to request %, not %',
            v_sample.sample_id, v_sample.request_id, v_request.request_id;
    END IF;
    IF v_sample.patient_id <> v_request.patient_id THEN
        RAISE EXCEPTION 'sample % is from patient %, but request % is for patient %',
            v_sample.sample_id, v_sample.patient_id, v_request.request_id, v_request.patient_id;
    END IF;

    v_age := now() - coalesce(v_sample.received_at, v_sample.collected_at);
    IF v_age > interval '72 hours' THEN
        RAISE EXCEPTION 'BR17: sample % was taken % ago; a crossmatch is valid for 72 hours',
            v_sample.sample_id, date_trunc('hour', v_age);
    END IF;

    -- BR20: the issuer must work where the unit currently is
    IF NOT EXISTS (SELECT 1 FROM staff s
                    WHERE s.staff_id = NEW.issued_by
                      AND s.facility_id = v_unit.current_facility_id) THEN
        RAISE EXCEPTION 'BR20: staff % does not work at facility %, which holds unit %',
            NEW.issued_by, v_unit.current_facility_id, v_unit.unit_id;
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_issue_check
    BEFORE INSERT ON issue
    FOR EACH ROW EXECUTE FUNCTION trg_issue_check();

COMMENT ON TRIGGER trg_issue_check ON issue IS
    'Refuses an issue that breaks BR11, BR15, BR16, BR17 or BR20.';

-- -----------------------------------------------------------------------------
-- 7. issue â€” after a valid issue, the unit is Issued and the request's status
--    reflects how many of its units have been supplied. Fulfilled quantity is
--    derived from issue, never stored twice.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_issue_done() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_issued INT;
    v_needed INT;
BEGIN
    PERFORM set_ctx(NEW.issued_by, 'Issued against request #' || NEW.request_id);
    UPDATE blood_unit SET current_status = 'Issued' WHERE unit_id = NEW.unit_id;

    SELECT count(*) INTO v_issued FROM issue WHERE request_id = NEW.request_id;
    SELECT quantity  INTO v_needed FROM blood_request WHERE request_id = NEW.request_id;

    UPDATE blood_request
       SET status = CASE WHEN v_issued >= v_needed THEN 'Fulfilled'
                         ELSE 'Partially Fulfilled' END
     WHERE request_id = NEW.request_id
       AND status IN ('Pending', 'Partially Fulfilled');

    UPDATE patient_sample
       SET testing_status = 'Crossmatched'
     WHERE sample_id = NEW.sample_id;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_issue_done
    AFTER INSERT ON issue
    FOR EACH ROW EXECUTE FUNCTION trg_issue_done();

COMMENT ON TRIGGER trg_issue_done ON issue IS
    'Marks the unit Issued and updates the request to Partially Fulfilled / Fulfilled (BR15, BR18).';

-- -----------------------------------------------------------------------------
-- 8. testing_result â€” test_status is derived from the result value.
--    A screening result is reactive or it is not; storing a "Reactive" value
--    with a "Completed" status is a contradiction, and it was possible to create
--    that contradiction from a screen that only sends the result. This trigger
--    removes the possibility: whatever the caller sends, the status follows the
--    value, so trg_test_result (BR5) always fires when it should.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_test_status_from_result() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.test_status = 'Pending' THEN
        RETURN NEW;                       -- a pending test has no outcome yet
    END IF;

    IF NEW.result_value ~* '^non[\s-]?reactive$' OR NEW.result_value ~* '^negative$' THEN
        NEW.test_status := 'Completed';       -- explicitly non-reactive
    ELSIF NEW.result_value ~* 'reactive' OR NEW.result_value ~* '^positive$' THEN
        NEW.test_status := 'Reactive';
    ELSE
        NEW.test_status := 'Completed';       -- e.g. an ABO/Rh group
    END IF;

    RETURN NEW;
END $$;

CREATE TRIGGER trg_test_status_from_result
    BEFORE INSERT OR UPDATE OF result_value, test_status
    ON testing_result
    FOR EACH ROW EXECUTE FUNCTION trg_test_status_from_result();

COMMENT ON TRIGGER trg_test_status_from_result ON testing_result IS
    'Keeps test_status consistent with result_value so a reactive result can never be stored as merely Completed (BR5).';
