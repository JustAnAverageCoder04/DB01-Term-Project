import { query, run } from "@/lib/db";

/**
 * Laboratory screens. The worklist is every unit that cannot be released yet,
 * with the tests already recorded against it and its donation.
 */

/** The screening panel BR4 requires before a unit may be released. */
export const REQUIRED_TESTS = [
  "ABO/Rh",
  "HIV",
  "HBV",
  "HCV",
  "Syphilis",
  "Malaria",
  "Antibody Screen",
] as const;

export type LabUnit = {
  unit_id: number;
  unit_label: string;
  din: string;
  abo_rh: string;
  product_code: string;
  component_class: string;
  effective_status: string;
  expiration_date_time: string;
  days_to_expiry: number;
  facility_name: string;
  donor_name: string;
  completed_tests: string[];
  reactive_tests: number;
};

/** L-01 · units waiting for screening or re-screening. */
export function labWorklist(): Promise<LabUnit[]> {
  return query<LabUnit>(
    `
    SELECT u.unit_id, u.unit_label, u.din, u.abo_rh, u.product_code, u.component_class,
           u.effective_status, u.expiration_date_time, u.days_to_expiry,
           u.facility_name, u.donor_name,
           (SELECT coalesce(array_agg(t.test_type ORDER BY t.test_type), '{}')
              FROM testing_result t
             WHERE (t.unit_id = u.unit_id OR t.din = u.din)
               AND t.test_status = 'Completed')                    AS completed_tests,
           (SELECT count(*)::int
              FROM testing_result t
             WHERE (t.unit_id = u.unit_id OR t.din = u.din)
               AND t.test_status = 'Reactive')                     AS reactive_tests
    FROM   v_unit_overview u
    WHERE  u.effective_status IN ('Needs_Testing', 'Needs_Retesting')
    ORDER  BY u.expiration_date_time
    `,
  );
}

export function technicians() {
  return query<{ staff_id: number; full_name: string; facility_id: number }>(
    `
    SELECT staff_id, full_name, facility_id
    FROM   staff
    WHERE  role IN ('Technician', 'Admin')
    ORDER  BY full_name
    `,
  );
}

/** L-02 · record one result. A reactive result is handled by the trigger (BR5). */
export async function recordTest(input: {
  unitId: number;
  testType: string;
  result: string;
  technicianId: number;
}): Promise<void> {
  await run(`SELECT record_test($1, $2, $3, $4)`, [
    input.unitId,
    input.testType,
    input.result,
    input.technicianId,
  ]);
}

/** L-03 · crossmatch samples and how long they stay valid (BR17). */
export function sampleWorklist() {
  return query<{
    sample_id: number;
    patient_name: string;
    request_id: number;
    required_abo_rh: string;
    requested_product_code: string;
    testing_status: string;
    collected_at: string;
    received_at: string | null;
    hours_old: number;
    still_valid: boolean;
  }>(
    `
    SELECT s.sample_id, p.full_name AS patient_name, r.request_id,
           r.required_abo_rh, r.requested_product_code, s.testing_status,
           s.collected_at, s.received_at,
           round(extract(epoch FROM (now() - coalesce(s.received_at, s.collected_at))) / 3600)::int AS hours_old,
           (now() - coalesce(s.received_at, s.collected_at)) <= interval '72 hours' AS still_valid
    FROM   patient_sample s
    JOIN   patient p       ON p.patient_id = s.patient_id
    JOIN   blood_request r ON r.request_id = s.request_id
    ORDER  BY s.sample_id DESC
    `,
  );
}
