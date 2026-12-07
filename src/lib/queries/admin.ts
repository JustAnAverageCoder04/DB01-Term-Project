import { query } from "@/lib/db";

/**
 * Administrator screens: reference data and the aggregate report.
 * Nothing is edited here on purpose - facilities, staff and product codes are
 * controlled reference data in this project, and the report is read-only.
 */

/**
 * The four numbers on the landing page. Each one answers "what is happening
 * right now", which is what the overview is for.
 */
export function homeStats() {
  return query<{
    ready: number;
    testing: number;
    open_requests: number;
    donors_today: number;
    donations: number;
  }>(
    `
    SELECT (SELECT count(*)::int FROM v_unit_overview WHERE issuable)                              AS ready,
           (SELECT count(*)::int FROM v_unit_overview
             WHERE effective_status IN ('Needs_Testing', 'Needs_Retesting'))                       AS testing,
           (SELECT count(*)::int FROM v_request_queue
             WHERE status IN ('Pending', 'Partially Fulfilled'))                                   AS open_requests,
           (SELECT count(*)::int FROM v_donor_eligibility WHERE can_donate)                        AS donors_today,
           (SELECT count(*)::int FROM donation)                                                    AS donations
    `,
  );
}

export function adminSummary() {
  return query<{
    facilities: number;
    staff: number;
    donors: number;
    donations: number;
    units: number;
    requests: number;
    issues: number;
  }>(
    `
    SELECT (SELECT count(*)::int FROM facility)        AS facilities,
           (SELECT count(*)::int FROM staff)           AS staff,
           (SELECT count(*)::int FROM donor)           AS donors,
           (SELECT count(*)::int FROM donation)        AS donations,
           (SELECT count(*)::int FROM blood_unit)      AS units,
           (SELECT count(*)::int FROM blood_request)   AS requests,
           (SELECT count(*)::int FROM issue)           AS issues
    `,
  );
}

/** Units per facility and status - the A-01 style inventory report. */
export function facilityReport() {
  return query<{
    facility_id: number;
    facility_name: string;
    ready: number;
    testing: number;
    quarantined: number;
    issued: number;
    discarded: number;
    total: number;
  }>(
    `
    SELECT facility_id, facility_name,
           count(*) FILTER (WHERE effective_status = 'Ready_for_Issue')::int AS ready,
           count(*) FILTER (WHERE effective_status IN ('Needs_Testing', 'Needs_Retesting'))::int AS testing,
           count(*) FILTER (WHERE effective_status = 'Quarantined')::int     AS quarantined,
           count(*) FILTER (WHERE effective_status = 'Issued')::int          AS issued,
           count(*) FILTER (WHERE effective_status IN ('Discarded', 'Expired'))::int AS discarded,
           count(*)::int                                                     AS total
    FROM   v_unit_overview
    GROUP  BY facility_id, facility_name
    ORDER  BY facility_name
    `,
  );
}

/** Donation activity per facility, for the report tab. */
export function donationReport() {
  return query<{
    facility_name: string;
    donations: number;
    completed: number;
    scheduled: number;
    units_produced: number;
  }>(
    `
    SELECT f.facility_name,
           count(DISTINCT d.din)::int                            AS donations,
           count(DISTINCT d.din) FILTER (WHERE d.status = 'Completed')::int   AS completed,
           count(DISTINCT d.din) FILTER (WHERE d.status = 'Scheduled')::int   AS scheduled,
           count(u.unit_id)::int                                 AS units_produced
    FROM   facility f
    LEFT   JOIN donation   d ON d.facility_id = f.facility_id
    LEFT   JOIN blood_unit u ON u.din = d.din
    GROUP  BY f.facility_name
    ORDER  BY f.facility_name
    `,
  );
}

export function staffList() {
  return query<{
    staff_id: number;
    full_name: string;
    role: string;
    email: string;
    phone: string;
    facility_name: string;
  }>(
    `
    SELECT s.staff_id, s.full_name, s.role, s.email, s.phone, f.facility_name
    FROM   staff s
    JOIN   facility f ON f.facility_id = s.facility_id
    ORDER  BY f.facility_name, s.role, s.full_name
    `,
  );
}

export function productList() {
  return query<{
    product_code: string;
    component_class: string;
    modifier: string;
    shelf_life_days: number;
    storage_temp_min: string;
    storage_temp_max: string;
  }>(
    `
    SELECT product_code, component_class, modifier, shelf_life_days,
           storage_temp_min, storage_temp_max
    FROM   product_reference
    ORDER  BY component_class
    `,
  );
}
