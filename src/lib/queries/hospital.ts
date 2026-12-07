import { one, query, run } from "@/lib/db";

/**
 * Hospital screens: search the central inventory (BR19) and submit requests.
 */

export type RequestRow = {
  request_id: number;
  hospital_id: number;
  hospital_name: string;
  patient_id: number;
  patient_name: string;
  mrn: string;
  required_abo_rh: string;
  requested_product_code: string;
  component_class: string;
  quantity: number;
  issued_units: number;
  remaining_units: number;
  urgency: string;
  urgency_rank: number;
  request_date: string;
  needed_by: string | null;
  status: string;
  overdue: boolean;
};

export function listHospitals() {
  return query<{ hospital_id: number; hospital_name: string }>(
    `SELECT hospital_id, hospital_name FROM hospital ORDER BY hospital_name`,
  );
}

export function listPatients(hospitalId?: number | null) {
  return query<{ patient_id: number; full_name: string; mrn: string; abo_rh: string; hospital_id: number }>(
    `
    SELECT patient_id, full_name, mrn, abo_rh, hospital_id
    FROM   patient
    WHERE  ($1::int IS NULL OR hospital_id = $1)
    ORDER  BY full_name
    `,
    [hospitalId ?? null],
  );
}

/** H-02 · central inventory search. Empty filters mean "everything available". */
export function searchInventory(filter: { aboRh?: string; productCode?: string; facilityId?: number }) {
  return query<{
    facility_id: number;
    facility_name: string;
    facility_address: string;
    abo_rh: string;
    product_code: string;
    component_class: string;
    units_available: number;
    earliest_expiry: string;
    last_tested_at: string | null;
  }>(
    `
    SELECT facility_id, facility_name, facility_address, abo_rh, product_code,
           component_class, units_available, earliest_expiry, last_tested_at
    FROM   v_central_inventory
    WHERE  ($1::text IS NULL OR abo_rh = $1)
      AND  ($2::text IS NULL OR product_code = $2)
      AND  ($3::int  IS NULL OR facility_id = $3)
    ORDER  BY facility_name, abo_rh, component_class
    `,
    [filter.aboRh || null, filter.productCode || null, filter.facilityId ?? null],
  );
}

/** H-07 · requests, newest first, with derived fulfilment. */
export function listRequests(status?: string | null): Promise<RequestRow[]> {
  return query<RequestRow>(
    `
    SELECT *
    FROM   v_request_queue
    WHERE  ($1::text IS NULL OR status = $1)
    ORDER  BY urgency_rank, needed_by NULLS LAST, request_date DESC
    `,
    [status || null],
  );
}

export function getRequest(requestId: number): Promise<RequestRow | null> {
  return one<RequestRow>(`SELECT * FROM v_request_queue WHERE request_id = $1`, [requestId]);
}

export function requestSamples(requestId: number) {
  return query<{
    sample_id: number;
    testing_status: string;
    collected_at: string;
    received_at: string | null;
    still_valid: boolean;
  }>(
    `
    SELECT sample_id, testing_status, collected_at, received_at,
           (now() - coalesce(received_at, collected_at)) <= interval '72 hours' AS still_valid
    FROM   patient_sample
    WHERE  request_id = $1
    ORDER  BY sample_id DESC
    `,
    [requestId],
  );
}

export function requestIssues(requestId: number) {
  return query<{
    issue_id: number;
    unit_label: string;
    abo_rh: string;
    product_code: string;
    component_class: string;
    crossmatch_result: string;
    issue_timestamp: string;
    issued_by_name: string;
  }>(
    `
    SELECT i.issue_id, u.unit_label, u.abo_rh, u.product_code, u.component_class,
           i.crossmatch_result, i.issue_timestamp, s.full_name AS issued_by_name
    FROM   issue i
    JOIN   v_unit_overview u ON u.unit_id = i.unit_id
    JOIN   staff s          ON s.staff_id = i.issued_by
    WHERE  i.request_id = $1
    ORDER  BY i.issue_timestamp DESC
    `,
    [requestId],
  );
}

/** H-03 · create a request. The CHECK constraints validate group, urgency and the deadline. */
export async function createRequest(input: {
  hospitalId: number;
  patientId: number;
  aboRh: string;
  productCode: string;
  quantity: number;
  urgency: string;
  neededBy: string | null;
}): Promise<number> {
  const row = await one<{ request_id: number }>(
    `
    INSERT INTO blood_request
        (hospital_id, patient_id, required_abo_rh, requested_product_code,
         quantity, urgency, needed_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING request_id
    `,
    [
      input.hospitalId,
      input.patientId,
      input.aboRh,
      input.productCode,
      input.quantity,
      input.urgency,
      input.neededBy,
    ],
  );
  return row!.request_id;
}

/** H-05 · take a crossmatch sample for a request (valid 72 hours, BR17). */
export async function createSample(requestId: number, staffId?: number | null): Promise<number> {
  const row = await one<{ sample_id: number }>(
    `
    INSERT INTO patient_sample (patient_id, request_id, collected_at, received_at, testing_status, collected_by)
    SELECT patient_id, request_id, now(), now(), 'Received',
           coalesce($2::int, (SELECT min(staff_id) FROM staff WHERE role = 'Technician'))
    FROM   blood_request
    WHERE  request_id = $1
    RETURNING sample_id
    `,
    [requestId, staffId ?? null],
  );
  return row!.sample_id;
}

/** H-05 · issue a unit. All of BR11/15/16/17/20 is checked by the trigger. */
export async function issueUnit(input: {
  requestId: number;
  unitId: number;
  sampleId: number;
  staffId: number;
}): Promise<void> {
  await run(`SELECT issue_unit($1, $2, $3, 'Compatible', $4)`, [
    input.requestId,
    input.unitId,
    input.sampleId,
    input.staffId,
  ]);
}
