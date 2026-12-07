import { one, query, run, tx } from "@/lib/db";

/**
 * Blood-bank screens: inventory, one unit, recording a donation, and the
 * status actions. Every status change goes through a procedure so the audit
 * trigger records who did it and why.
 */

export type UnitRow = {
  unit_id: number;
  unit_label: string;
  din: string;
  unit_suffix: string;
  product_code: string;
  component_class: string;
  abo_rh: string;
  volume_ml: number;
  current_status: string;
  effective_status: string;
  issuable: boolean;
  expiration_date_time: string;
  days_to_expiry: number;
  status_updated_at: string;
  last_tested_at: string | null;
  storage_location: string;
  discard_reason: string | null;
  facility_id: number;
  facility_name: string;
  donor_id: number;
  donor_name: string;
  donor_contact: string;
  collection_date_time: string;
};

export function listFacilities() {
  return query<{ facility_id: number; facility_name: string; address: string; facility_type: string }>(
    `SELECT facility_id, facility_name, address, facility_type FROM facility ORDER BY facility_name`,
  );
}

export function listProducts() {
  return query<{
    product_code: string;
    component_class: string;
    modifier: string;
    shelf_life_days: number;
    storage_temp_min: string;
    storage_temp_max: string;
  }>(`SELECT * FROM product_reference ORDER BY component_class`);
}

/** B-01 · the four counts at the top of the bank dashboard. */
export function inventorySummary() {
  return query<{ status: string; units: number }>(
    `
    SELECT effective_status AS status, count(*)::int AS units
    FROM   v_unit_overview
    GROUP  BY effective_status
    ORDER  BY effective_status
    `,
  );
}

export type UnitFilter = {
  facilityId?: number | null;
  aboRh?: string | null;
  productCode?: string | null;
  status?: string | null;
};

/** B-02 · inventory list with the three filters. */
export function listUnits(filter: UnitFilter = {}): Promise<UnitRow[]> {
  return query<UnitRow>(
    `
    SELECT *
    FROM   v_unit_overview
    WHERE  ($1::int  IS NULL OR facility_id   = $1)
      AND  ($2::text IS NULL OR abo_rh        = $2)
      AND  ($3::text IS NULL OR product_code  = $3)
      AND  ($4::text IS NULL OR effective_status = $4)
    ORDER  BY expiration_date_time ASC
    `,
    [
      filter.facilityId ?? null,
      filter.aboRh || null,
      filter.productCode || null,
      filter.status || null,
    ],
  );
}

export function getUnit(unitId: number): Promise<UnitRow | null> {
  return one<UnitRow>(`SELECT * FROM v_unit_overview WHERE unit_id = $1`, [unitId]);
}

/** B-04 · the audit timeline written by trg_unit_status_change. */
export function unitHistory(unitId: number) {
  return query<{
    history_id: number;
    old_status: string | null;
    new_status: string;
    changed_at: string;
    changed_by: number | null;
    staff_name: string | null;
    reason: string | null;
  }>(
    `
    SELECT h.history_id, h.old_status, h.new_status, h.changed_at,
           h.changed_by, s.full_name AS staff_name, h.reason
    FROM   unit_status_history h
    LEFT   JOIN staff s ON s.staff_id = h.changed_by
    WHERE  h.unit_id = $1
    ORDER  BY h.changed_at DESC, h.history_id DESC
    `,
    [unitId],
  );
}

export function unitTests(unitId: number) {
  return query<{
    test_id: number;
    test_type: string;
    result_value: string;
    test_status: string;
    test_timestamp: string;
    technician: string;
  }>(
    `
    SELECT t.test_id, t.test_type, t.result_value, t.test_status, t.test_timestamp,
           s.full_name AS technician
    FROM   testing_result t
    JOIN   staff s ON s.staff_id = t.technician_id
    WHERE  t.unit_id = $1
    ORDER  BY t.test_timestamp DESC
    `,
    [unitId],
  );
}

export function expiringUnits(limit = 8) {
  return query<UnitRow>(`SELECT * FROM v_expiring_units LIMIT $1`, [limit]);
}

/**
 * Every donor, eligible first, for the record-donation form.
 *
 * All donors are listed on purpose. Picking somebody who is not eligible lets
 * the database refuse the donation with its own message ("BR2: donor 1 last
 * donated on ..."), which is exactly the behaviour the report needs to show.
 * The form marks the ineligible ones so nobody is misled.
 */
export function donorsForDonation() {
  return query<{
    donor_id: number;
    full_name: string;
    abo_rh: string;
    contact_number: string;
    can_donate: boolean;
    days_since_last_donation: number | null;
    eligibility_status: string;
  }>(
    `
    SELECT donor_id, full_name, abo_rh, contact_number,
           can_donate, days_since_last_donation, eligibility_status
    FROM   v_donor_eligibility
    ORDER  BY can_donate DESC, full_name
    `,
  );
}

/** Staff with their facility, for the "recorded by" selector. */
export function staffWithFacility() {
  return query<{
    staff_id: number;
    full_name: string;
    role: string;
    facility_id: number;
    facility_name: string;
  }>(
    `
    SELECT s.staff_id, s.full_name, s.role, s.facility_id, f.facility_name
    FROM   staff s
    JOIN   facility f ON f.facility_id = s.facility_id
    WHERE  s.role IN ('Bank Staff', 'Admin')
    ORDER  BY f.facility_name, s.full_name
    `,
  );
}

/** The facility a staff member works at: a donation's facility follows its collector. */
export function staffFacility(staffId: number) {
  return one<{ facility_id: number; full_name: string }>(
    `SELECT facility_id, full_name FROM staff WHERE staff_id = $1`,
    [staffId],
  );
}

/** One donation, with donor, facility and collector - the "where did it go" page. */
export function getDonation(din: string) {
  return one<{
    din: string;
    collection_date_time: string;
    donation_type: string;
    volume_ml: number;
    container_catalog_no: string;
    container_lot_no: string;
    status: string;
    facility_name: string;
    collector: string;
    donor_id: number;
    donor_name: string;
    donor_group: string;
    contact_number: string;
  }>(
    `
    SELECT d.din, d.collection_date_time, d.donation_type, d.volume_ml,
           d.container_catalog_no, d.container_lot_no, d.status,
           f.facility_name, s.full_name AS collector,
           don.donor_id, don.full_name AS donor_name, don.abo_rh AS donor_group,
           don.contact_number
    FROM   donation d
    JOIN   facility f ON f.facility_id = d.facility_id
    JOIN   staff s    ON s.staff_id    = d.staff_id
    JOIN   donor don  ON don.donor_id  = d.donor_id
    WHERE  d.din = $1
    `,
    [din],
  );
}

/** The component units produced by one donation. */
export function donationUnits(din: string) {
  return query<UnitRow>(`SELECT * FROM v_unit_overview WHERE din = $1 ORDER BY unit_suffix`, [din]);
}

/**
 * Record a donation and split it into components in one transaction.
 * The DIN is generated by the trigger; the split is a stored procedure.
 */
export async function recordDonation(input: {
  donorId: number;
  facilityId: number;
  staffId: number;
  donationType: string;
  volumeMl: number;
  catalogNo: string;
  lotNo: string;
  productCodes: string[];
}): Promise<string> {
  return tx(async (client) => {
    const donation = await client.query<{ din: string }>(
      `
      INSERT INTO donation
          (donor_id, collection_date_time, facility_id, staff_id,
           donation_type, volume_ml, container_catalog_no, container_lot_no)
      VALUES ($1, now(), $2, $3, $4, $5, $6, $7)
      RETURNING din
      `,
      [
        input.donorId,
        input.facilityId,
        input.staffId,
        input.donationType,
        input.volumeMl,
        input.catalogNo,
        input.lotNo,
      ],
    );

    const din = donation.rows[0].din;

    if (input.productCodes.length > 0) {
      await client.query(`SELECT split_donation($1, $2)`, [din, input.productCodes]);
    }

    return din;
  });
}

/* ------------------------------------------------------------------------- */
/* status actions - each one is a single call into a procedure               */
/* ------------------------------------------------------------------------- */

export async function markReady(unitId: number, staffId: number): Promise<void> {
  await run(`SELECT mark_ready($1, $2)`, [unitId, staffId]);
}

export async function quarantineUnit(unitId: number, reason: string, staffId: number): Promise<void> {
  await run(`SELECT quarantine_unit($1, $2, $3)`, [unitId, reason, staffId]);
}

export async function discardUnit(unitId: number, reason: string, staffId: number): Promise<void> {
  await run(`SELECT discard_unit($1, $2, $3)`, [unitId, reason, staffId]);
}

export async function transferUnit(
  unitId: number,
  toFacilityId: number,
  staffId: number,
  reason: string,
): Promise<void> {
  await run(`SELECT transfer_unit($1, $2, $3, $4)`, [unitId, toFacilityId, staffId, reason]);
}

/** Open requests, for the B-06 "offer stock" screen. */
export function openRequests() {
  return query<{
    request_id: number;
    hospital_name: string;
    patient_name: string;
    required_abo_rh: string;
    requested_product_code: string;
    component_class: string;
    quantity: number;
    issued_units: number;
    remaining_units: number;
    urgency: string;
    needed_by: string | null;
    status: string;
    overdue: boolean;
  }>(
    `
    SELECT *
    FROM   v_request_queue
    WHERE  status IN ('Pending', 'Partially Fulfilled')
    ORDER  BY urgency_rank, needed_by NULLS LAST
    `,
  );
}

/** Units that actually match one request, ready to be issued. */
export function unitsForRequest(requestId: number) {
  return query<UnitRow>(
    `
    SELECT u.*
    FROM   v_unit_overview u
    JOIN   blood_request r ON r.request_id = $1
    WHERE  u.issuable
      AND  u.abo_rh = r.required_abo_rh
      AND  u.product_code = r.requested_product_code
    ORDER  BY u.expiration_date_time
    `,
    [requestId],
  );
}

/**
 * The staff member recorded as the actor of a unit action: the first Bank Staff
 * of the facility that currently holds the unit. In a system with logins this
 * would be the session user; here it keeps the audit trail meaningful without
 * an authentication layer.
 */
export async function actingBankStaff(unitId: number): Promise<number | null> {
  const row = await one<{ staff_id: number }>(
    `
    SELECT s.staff_id
    FROM   staff s
    JOIN   blood_unit u ON u.current_facility_id = s.facility_id
    WHERE  u.unit_id = $1 AND s.role = 'Bank Staff'
    ORDER  BY s.staff_id
    LIMIT  1
    `,
    [unitId],
  );
  return row?.staff_id ?? null;
}
