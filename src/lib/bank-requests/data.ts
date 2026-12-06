import "server-only";

import { query } from "@/lib/db";
import { toDate, type BloodComponent, type BloodGroup } from "@/lib/inventory/rules";

/**
 * Module 11 - broadcasting hospital requests to blood banks.
 *
 * Read-only view over Module 10's `requests` table (contract:
 * docs/member-5/MODULE-10-HOSPITAL-REQUESTS.md). A verified blood bank sees every
 * Open and Partially Fulfilled request (A-17); the matches-stock indicator is
 * added in 11.2.
 */

export type RequestUrgency = "Critical" | "Urgent" | "Planned";
export type BroadcastStatus = "open" | "partially_fulfilled";

export interface BroadcastRequest {
  id: string;
  requestNumber: string;
  hospitalName: string;
  hospitalArea: string;
  hospitalVerified: boolean;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  units: number;
  unitsReceived: number;
  urgency: RequestUrgency;
  status: BroadcastStatus;
  neededBy: string;
  /** FR-REQ-10: the requested delivery date, shown to verified banks. */
  deliveryDate: string;
  /** 11.2: units this bank could offer right now (0 when none match). */
  matchUnits: number;
}

interface Row {
  id: string;
  request_number: string;
  hospital_name: string;
  hospital_area: string | null;
  hospital_address: string | null;
  hospital_verified: boolean;
  blood_group: string;
  component: string;
  units: number | string;
  units_received: number | string;
  urgency: RequestUrgency;
  status: BroadcastStatus;
  needed_by: Date | string;
  delivery_date: string;
}

const URGENCY_ORDER = `CASE r.urgency WHEN 'Critical' THEN 0 WHEN 'Urgent' THEN 1 ELSE 2 END`;

/**
 * 11.2: what this bank can actually offer, per blood group + component.
 *
 * Only Approved, unexpired, non-archived batches count, minus units already held
 * by active reservations - the same rule as `rules.countsAsAvailable`, so the
 * figure agrees with the inventory screens and the hospital search.
 */
async function ownAvailableUnits(
  organizationId: string,
): Promise<Map<string, number>> {
  const result = await query<{
    blood_group: string;
    component: string;
    units: number | string;
    reserved: number | string;
  }>(
    `SELECT b.blood_group,
            b.component,
            SUM(b.units) AS units,
            COALESCE(SUM(r.reserved), 0) AS reserved
       FROM inventory_batches b
       LEFT JOIN (
         SELECT batch_id, SUM(units) AS reserved
           FROM inventory_reservations
          WHERE status = 'active'
            AND hold_until > now()
          GROUP BY batch_id
       ) r ON r.batch_id = b.id
      WHERE b.organization_id = $1
        AND b.archived_at IS NULL
        AND b.status = 'approved'
        AND b.expires_at > now()
      GROUP BY b.blood_group, b.component`,
    [organizationId],
  );

  const available = new Map<string, number>();
  for (const row of result.rows) {
    available.set(
      `${row.blood_group}|${row.component}`,
      Math.max(0, Number(row.units) - Number(row.reserved)),
    );
  }
  return available;
}

/**
 * 11.1 + 11.2: every Open and Partially Fulfilled request, most urgent first and
 * then by the soonest needed-by time, each with the units this bank could offer.
 * Expired requests are handled by `sweepExpiredRequests` before this runs.
 */
export async function listBroadcastRequests(
  organizationId: string,
): Promise<BroadcastRequest[]> {
  const [result, available] = await Promise.all([
    query<Row>(
      `SELECT r.id,
              r.request_number,
              o.name AS hospital_name,
              o.area AS hospital_area,
              o.address_karachi AS hospital_address,
              (o.verification_status = 'verified') AS hospital_verified,
              r.blood_group,
              r.component,
              r.units,
              r.units_received,
              r.urgency,
              r.status,
              r.needed_by,
              to_char(r.delivery_date, 'YYYY-MM-DD') AS delivery_date
         FROM requests r
         JOIN organizations o ON o.id = r.hospital_organization_id
        WHERE r.status IN ('open', 'partially_fulfilled')
        ORDER BY ${URGENCY_ORDER}, r.needed_by ASC, r.created_at ASC`,
    ),
    ownAvailableUnits(organizationId),
  ]);

  return result.rows.map((row) => ({
    id: row.id,
    requestNumber: row.request_number,
    hospitalName: row.hospital_name,
    hospitalArea: (row.hospital_area && row.hospital_area.trim()) || row.hospital_address || "",
    hospitalVerified: Boolean(row.hospital_verified),
    bloodGroup: row.blood_group as BloodGroup,
    component: row.component as BloodComponent,
    units: Number(row.units),
    unitsReceived: Number(row.units_received),
    urgency: row.urgency,
    status: row.status,
    neededBy: (toDate(row.needed_by) ?? new Date(0)).toISOString(),
    deliveryDate: row.delivery_date,
    matchUnits: available.get(`${row.blood_group}|${row.component}`) ?? 0,
  }));
}
