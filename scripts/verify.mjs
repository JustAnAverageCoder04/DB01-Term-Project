#!/usr/bin/env node
/**
 * ============================================================================
 *  scripts/verify.mjs — does the database actually enforce the 22 rules?
 * ============================================================================
 *
 *  Every check below is a real attempt to break a rule, followed by a real
 *  assertion about what happened. The whole run happens inside ONE transaction
 *  that is rolled back at the end, so running it never changes your demo data.
 *
 *      node scripts/verify.mjs
 *
 *  Exit code 0 = every rule held. Exit code 1 = something is wrong, and the
 *  failing check prints the message the database returned.
 * ============================================================================
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

async function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    let text;
    try {
      text = await readFile(path.join(root, file), "utf8");
    } catch {
      continue;
    }
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}

await loadEnv();

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query("BEGIN");

// ---------------------------------------------------------------------------
// harness
// ---------------------------------------------------------------------------

const results = [];

async function check(rule, description, fn) {
  await client.query("SAVEPOINT check_sp");
  try {
    const detail = await fn();
    results.push({ rule, description, ok: true, detail });
  } catch (error) {
    results.push({ rule, description, ok: false, detail: error.message });
  }
  await client.query("ROLLBACK TO SAVEPOINT check_sp");
}

async function q(sql, params = []) {
  return (await client.query(sql, params)).rows;
}

/** Assert the database refuses a statement, optionally with a matching message. */
async function refused(sql, params, pattern) {
  try {
    await client.query(sql, params);
  } catch (error) {
    if (pattern && !pattern.test(error.message)) {
      throw new Error(`refused, but for the wrong reason: ${error.message}`);
    }
    return error.message;
  }
  throw new Error("the database ACCEPTED a statement it should have refused");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// ---------------------------------------------------------------------------
// fixtures - created inside the transaction, rolled back with everything else
// ---------------------------------------------------------------------------

let phoneSeq = 0;
const staffCache = {};

async function staff(facilityId, role = "Bank Staff") {
  const key = `${facilityId}:${role}`;
  if (!staffCache[key]) {
    const rows = await q(
      `SELECT staff_id FROM staff WHERE facility_id = $1 AND role = $2 ORDER BY staff_id LIMIT 1`,
      [facilityId, role],
    );
    staffCache[key] = rows[0].staff_id;
  }
  return staffCache[key];
}

async function newDonor({ dob = "1990-01-01", aboRh = "O+" } = {}) {
  phoneSeq += 1;
  const rows = await q(
    `INSERT INTO donor (full_name, date_of_birth, gender, abo_rh, contact_number)
     VALUES ($1, $2, 'Male', $3, $4) RETURNING donor_id`,
    [`Verify Donor ${phoneSeq}`, dob, aboRh, `0311-99${String(phoneSeq).padStart(5, "0")}`],
  );
  return rows[0].donor_id;
}

async function newDonation({ donorId, facilityId = 1, daysAgo = 0, products = ["E0001"] }) {
  const donor = donorId ?? (await newDonor());
  const rows = await q(
    `INSERT INTO donation (donor_id, collection_date_time, facility_id, staff_id,
                           donation_type, volume_ml, container_catalog_no, container_lot_no)
     VALUES ($1, now() - ($2 || ' days')::interval, $3, $4, 'Whole Blood', 450, 'VERIFY', 'VERIFY')
     RETURNING din`,
    [donor, daysAgo, facilityId, await staff(facilityId)],
  );
  const din = rows[0].din;
  if (products.length > 0) {
    await q(`SELECT split_donation($1, $2::varchar[])`, [din, products]);
  }
  return { donorId: donor, din };
}

async function unitsOf(din) {
  return q(
    `SELECT unit_id, product_code, current_status, expiration_date_time
     FROM blood_unit WHERE din = $1 ORDER BY unit_suffix`,
    [din],
  );
}

/** Record the whole screening panel, then release the unit. */
async function makeReady({ aboRh = "O+", facilityId = 1 } = {}) {
  const { donorId, din } = await newDonation({ facilityId, products: ["E0001"] });
  const [unit] = await unitsOf(din);
  const tech = await staff(facilityId, "Technician");
  await q(
    `INSERT INTO testing_result (din, unit_id, test_type, result_value, test_status, technician_id)
     SELECT $1, $2, t, 'Non-reactive', 'Completed', $3
     FROM (VALUES ('ABO/Rh'), ('HIV'), ('HBV'), ('HCV'), ('Syphilis'), ('Malaria'), ('Antibody Screen')) AS x(t)`,
    [din, unit.unit_id, tech],
  );
  await q(`SELECT mark_ready($1, $2)`, [unit.unit_id, tech]);
  return { donorId, din, unitId: unit.unit_id, facilityId };
}

async function newRequest({ aboRh = "O+", product = "E0001", quantity = 1, urgency = "Routine" } = {}) {
  const rows = await q(
    `INSERT INTO blood_request (hospital_id, patient_id, required_abo_rh, requested_product_code,
                                quantity, urgency, needed_by)
     VALUES (1, 1, $1, $2, $3, $4, now() + interval '1 day') RETURNING request_id`,
    [aboRh, product, quantity, urgency],
  );
  return rows[0].request_id;
}

async function newSample(requestId, hoursOld = 0) {
  const rows = await q(
    `INSERT INTO patient_sample (patient_id, request_id, collected_at, received_at, testing_status, collected_by)
     SELECT patient_id, request_id,
            now() - ($2 || ' hours')::interval,
            now() - ($2 || ' hours')::interval,
            'Received', (SELECT min(staff_id) FROM staff WHERE role = 'Technician')
     FROM blood_request WHERE request_id = $1
     RETURNING sample_id`,
    [requestId, hoursOld],
  );
  return rows[0].sample_id;
}

// ---------------------------------------------------------------------------
// schema
// ---------------------------------------------------------------------------

await check("schema", "14 tables, 6 views, triggers and functions are present", async () => {
  const [counts] = await q(`
    SELECT
      (SELECT count(*) FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE')::int AS tables,
      (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'v')::int AS views,
      (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal)::int AS triggers,
      (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public')::int AS functions
  `);
  assert(counts.tables === 14, `expected 14 tables, found ${counts.tables}`);
  assert(counts.views === 6, `expected 6 views, found ${counts.views}`);
  assert(counts.triggers >= 7, `expected at least 7 triggers, found ${counts.triggers}`);
  assert(counts.functions >= 10, `expected at least 10 functions, found ${counts.functions}`);
  return `${counts.tables} tables, ${counts.views} views, ${counts.triggers} triggers, ${counts.functions} functions`;
});

// ---------------------------------------------------------------------------
// A. donor eligibility
// ---------------------------------------------------------------------------

await check("BR1", "an underage donor cannot donate", async () => {
  const donorId = await newDonor({ dob: "2012-01-01" });
  const message = await refused(
    `INSERT INTO donation (donor_id, collection_date_time, facility_id, staff_id,
                           donation_type, volume_ml, container_catalog_no, container_lot_no)
     VALUES ($1, now(), 1, $2, 'Whole Blood', 450, 'V', 'V')`,
    [donorId, await staff(1)],
    /BR1/,
  );
  return message;
});

await check("BR2", "a second donation inside 90 days is refused", async () => {
  const { donorId } = await newDonation({ products: [] });
  const message = await refused(
    `INSERT INTO donation (donor_id, collection_date_time, facility_id, staff_id,
                           donation_type, volume_ml, container_catalog_no, container_lot_no)
     VALUES ($1, now(), 1, $2, 'Whole Blood', 450, 'V', 'V')`,
    [donorId, await staff(1)],
    /BR2/,
  );
  return message;
});

await check("BR3", "a deferred donor cannot donate", async () => {
  const donorId = await newDonor();
  await q(`UPDATE donor SET deferred_flag = TRUE, eligibility_status = 'Temporarily Deferred' WHERE donor_id = $1`, [
    donorId,
  ]);
  const message = await refused(
    `INSERT INTO donation (donor_id, collection_date_time, facility_id, staff_id,
                           donation_type, volume_ml, container_catalog_no, container_lot_no)
     VALUES ($1, now(), 1, $2, 'Whole Blood', 450, 'V', 'V')`,
    [donorId, await staff(1)],
    /BR3/,
  );
  return message;
});

// ---------------------------------------------------------------------------
// B. donation and testing
// ---------------------------------------------------------------------------

await check("BR4", "a unit cannot be released before its panel is complete", async () => {
  const { din } = await newDonation({ products: ["E0001"] });
  const [unit] = await unitsOf(din);
  const message = await refused(`SELECT mark_ready($1, NULL)`, [unit.unit_id], /BR4/);
  return message;
});

await check("BR5", "a reactive result quarantines the unit and defers the donor", async () => {
  const { donorId, din } = await newDonation({ products: ["E0001"] });
  const [unit] = await unitsOf(din);
  // deliberately write status 'Completed': the trigger must correct it
  await q(
    `INSERT INTO testing_result (din, unit_id, test_type, result_value, test_status, technician_id)
     VALUES ($1, $2, 'HIV', 'Reactive', 'Completed', $3)`,
    [din, unit.unit_id, await staff(1, "Technician")],
  );
  const [after] = await q(`SELECT current_status FROM blood_unit WHERE unit_id = $1`, [unit.unit_id]);
  const [donor] = await q(`SELECT deferred_flag, eligibility_status FROM donor WHERE donor_id = $1`, [donorId]);
  assert(after.current_status === "Quarantined", `unit is ${after.current_status}, expected Quarantined`);
  assert(donor.deferred_flag === true, "the donor was not deferred");
  const [history] = await q(
    `SELECT count(*)::int AS n FROM unit_status_history WHERE unit_id = $1 AND new_status = 'Quarantined'`,
    [unit.unit_id],
  );
  assert(history.n === 1, "the quarantine was not written to unit_status_history");
  return `unit Quarantined, donor ${donor.eligibility_status}, history row written`;
});

await check("BR6", "a Ready unit older than 72 hours becomes Needs_Retesting", async () => {
  const { unitId } = await makeReady();
  await q(`UPDATE blood_unit SET status_updated_at = now() - interval '73 hours' WHERE unit_id = $1`, [unitId]);
  await q(`SELECT * FROM refresh_unit_statuses()`);
  const [unit] = await q(`SELECT current_status FROM blood_unit WHERE unit_id = $1`, [unitId]);
  assert(unit.current_status === "Needs_Retesting", `unit is ${unit.current_status}`);
  return `${unit.current_status} after the sweep`;
});

await check("BR7", "one donation splits into one unit per component", async () => {
  const { din } = await newDonation({ products: ["E0001", "E0003"] });
  const units = await unitsOf(din);
  assert(units.length === 2, `expected 2 units, got ${units.length}`);
  assert(units[0].product_code !== units[1].product_code, "both units have the same product code");
  return `${units.length} units: ${units.map((u) => u.product_code).join(", ")}`;
});

await check("BR8", "the generated DIN is 13 digits", async () => {
  const { din } = await newDonation({ products: [] });
  assert(/^\d{13}$/.test(din), `DIN "${din}" is not 13 digits`);
  return din;
});

await check("BR9", "expiry is collection time plus the product shelf life", async () => {
  const { din } = await newDonation({ products: ["E0001"] }); // Red Cells: 42 days
  const [row] = await q(
    `SELECT (u.expiration_date_time::date - d.collection_date_time::date)::int AS days
     FROM blood_unit u JOIN donation d ON d.din = u.din WHERE u.din = $1`,
    [din],
  );
  assert(row.days === 42, `expected 42 days, got ${row.days}`);
  return `${row.days} days`;
});

// ---------------------------------------------------------------------------
// C. inventory and storage
// ---------------------------------------------------------------------------

await check("BR11", "an expired unit is discarded by the sweep, with a reason", async () => {
  // 60 days ago + 42-day red cells = expired on creation
  const { din } = await newDonation({ daysAgo: 60, products: ["E0001"] });
  const [unit] = await unitsOf(din);
  await q(`SELECT * FROM refresh_unit_statuses()`);
  const [after] = await q(`SELECT current_status, discard_reason FROM blood_unit WHERE unit_id = $1`, [unit.unit_id]);
  assert(after.current_status === "Discarded", `unit is ${after.current_status}`);
  assert(after.discard_reason && after.discard_reason.length > 0, "no discard reason recorded");
  return after.discard_reason;
});

await check("BR12", "a unit must be quarantined before it can be discarded", async () => {
  const { din } = await newDonation({ products: ["E0001"] });
  const [unit] = await unitsOf(din);
  const message = await refused(`SELECT discard_unit($1, 'verify', $2)`, [unit.unit_id, await staff(1)], /BR12/);
  return message;
});

// ---------------------------------------------------------------------------
// D. requesting and issuing
// ---------------------------------------------------------------------------

await check("BR13", "a request with an unknown urgency is rejected", async () => {
  const message = await refused(
    `INSERT INTO blood_request (hospital_id, patient_id, required_abo_rh, requested_product_code,
                                quantity, urgency)
     VALUES (1, 1, 'O+', 'E0001', 1, 'ASAP')`,
    [],
    /urgency/,
  );
  return message;
});

await check("BR14", "the request queue ranks Emergency < Urgent < Routine", async () => {
  const rows = await q(`SELECT DISTINCT urgency, urgency_rank FROM v_request_queue ORDER BY urgency_rank`);
  const rank = Object.fromEntries(rows.map((row) => [row.urgency, row.urgency_rank]));
  assert(rank.Emergency === 1 && rank.Urgent === 2 && rank.Routine === 3, `wrong ranking: ${JSON.stringify(rank)}`);
  return `Emergency=1, Urgent=2, Routine=3`;
});

await check("BR15", "a unit can only be issued once", async () => {
  const { unitId } = await makeReady();
  const requestId = await newRequest({ quantity: 2 });
  const sampleId = await newSample(requestId);
  await q(`SELECT issue_unit($1, $2, $3, 'Compatible', $4)`, [requestId, unitId, sampleId, await staff(1)]);
  const message = await refused(
    `SELECT issue_unit($1, $2, $3, 'Compatible', $4)`,
    [requestId, unitId, sampleId, await staff(1)],
    /BR15/,
  );
  return message;
});

await check("BR16", "only a Ready_for_Issue unit can be issued", async () => {
  const { din } = await newDonation({ products: ["E0001"] }); // stays Needs_Testing
  const [unit] = await unitsOf(din);
  const requestId = await newRequest();
  const sampleId = await newSample(requestId);
  const message = await refused(
    `SELECT issue_unit($1, $2, $3, 'Compatible', $4)`,
    [requestId, unit.unit_id, sampleId, await staff(1)],
    /BR16/,
  );
  return message;
});

await check("BR17", "a crossmatch sample older than 72 hours is refused", async () => {
  const { unitId } = await makeReady();
  const requestId = await newRequest();
  const sampleId = await newSample(requestId, 80);
  const message = await refused(
    `SELECT issue_unit($1, $2, $3, 'Compatible', $4)`,
    [requestId, unitId, sampleId, await staff(1)],
    /BR17/,
  );
  return message;
});

await check("BR18", "the issue records who issued it, for which patient and request", async () => {
  const { unitId } = await makeReady();
  const requestId = await newRequest();
  const sampleId = await newSample(requestId);
  const issuer = await staff(1);
  const rows = await q(`SELECT issue_unit($1, $2, $3, 'Compatible', $4) AS issue_id`, [
    requestId,
    unitId,
    sampleId,
    issuer,
  ]);
  const [issue] = await q(
    `SELECT i.issued_by, i.patient_id, r.patient_id AS requested_patient, i.issue_timestamp
     FROM issue i JOIN blood_request r ON r.request_id = i.request_id WHERE i.issue_id = $1`,
    [rows[0].issue_id],
  );
  assert(issue.issued_by === issuer, "the issuer was not recorded");
  assert(issue.patient_id === issue.requested_patient, "the patient does not match the request");
  assert(issue.issue_timestamp !== null, "no timestamp");
  return `issue ${rows[0].issue_id} recorded issuer ${issue.issued_by}`;
});

await check("BR19", "the central inventory only reports stock that can actually be issued", async () => {
  // every row of the view must correspond to at least one issuable unit
  const [bad] = await q(`
    SELECT count(*)::int AS n
    FROM v_central_inventory c
    WHERE NOT EXISTS (
      SELECT 1 FROM v_unit_overview u
      WHERE u.issuable AND u.facility_id = c.facility_id
        AND u.abo_rh = c.abo_rh AND u.product_code = c.product_code
    )
  `);
  assert(bad.n === 0, `${bad.n} view rows have no issuable unit behind them`);
  const [total] = await q(`SELECT count(*)::int AS n FROM v_central_inventory`);
  return `${total.n} availability rows, all backed by issuable units`;
});

await check("BR20", "a unit moves between facilities only through a transfer", async () => {
  const { din } = await newDonation({ facilityId: 1, products: ["E0001"] });
  const [unit] = await unitsOf(din);
  await q(`SELECT transfer_unit($1, 2, $2, 'verify')`, [unit.unit_id, await staff(1)]);
  const [moved] = await q(`SELECT current_facility_id FROM blood_unit WHERE unit_id = $1`, [unit.unit_id]);
  assert(moved.current_facility_id === 2, "the unit did not move");
  const [row] = await q(`SELECT count(*)::int AS n FROM unit_transfer WHERE unit_id = $1`, [unit.unit_id]);
  assert(row.n === 1, "the transfer was not recorded");
  return `moved to facility 2, transfer row written`;
});

await check("BR20b", "staff cannot issue a unit held by another facility", async () => {
  const { unitId } = await makeReady({ facilityId: 1 });
  const requestId = await newRequest();
  const sampleId = await newSample(requestId);
  const message = await refused(
    `SELECT issue_unit($1, $2, $3, 'Compatible', $4)`,
    [requestId, unitId, sampleId, await staff(2)],
    /BR20/,
  );
  return message;
});

// ---------------------------------------------------------------------------
// E. centralisation and F. access
// ---------------------------------------------------------------------------

await check("BR21", "donor alerts only contain donors who can donate today", async () => {
  const [bad] = await q(`
    SELECT count(*)::int AS n
    FROM v_donor_alerts a
    JOIN v_donor_eligibility e ON e.donor_id = a.donor_id
    WHERE NOT e.can_donate OR e.abo_rh <> a.abo_rh
  `);
  assert(bad.n === 0, `${bad.n} ineligible donors appear in the alert list`);
  const [total] = await q(`SELECT count(*)::int AS n FROM v_donor_alerts`);
  return `${total.n} alert rows, all eligible and group-matched`;
});

await check("BR22", "roles are restricted to the three allowed values", async () => {
  const rows = await q(`SELECT DISTINCT role FROM staff ORDER BY role`);
  const allowed = ["Admin", "Bank Staff", "Technician"];
  const seen = rows.map((row) => row.role);
  assert(
    seen.every((role) => allowed.includes(role)),
    `unexpected roles: ${seen.join(", ")}`,
  );
  const message = await refused(
    `INSERT INTO staff (full_name, role, email, phone, facility_id)
     VALUES ('Bad Role', 'Surgeon', 'bad-role@verify.test', '000', 1)`,
    [],
    /role|check/i,
  );
  return `${seen.join(", ")} — and 'Surgeon' is ${message.startsWith("new row") ? "rejected" : "refused"}`;
});

// ---------------------------------------------------------------------------
// report
// ---------------------------------------------------------------------------

await client.query("ROLLBACK");
await client.end();

const pad = (text, width) => text.padEnd(width);
console.log("");
console.log(`  ${pad("RULE", 8)} ${pad("CHECK", 62)} RESULT`);
console.log(`  ${"-".repeat(8)} ${"-".repeat(62)} ${"-".repeat(6)}`);
for (const item of results) {
  console.log(`  ${pad(item.rule, 8)} ${pad(item.description, 62)} ${item.ok ? "PASS" : "FAIL"}`);
  if (!item.ok) console.log(`           -> ${item.detail}`);
}

const failed = results.filter((item) => !item.ok);
console.log("");
console.log(`  ${results.length - failed.length}/${results.length} checks passed`);
console.log("");

if (failed.length > 0) {
  process.exitCode = 1;
}
