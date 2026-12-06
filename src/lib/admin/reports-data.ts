import "server-only";

import { query } from "@/lib/db";
import { relationExists } from "./db-utils";
import { loadConsolidatedInventory } from "./inventory-data";
import type { ReportRange } from "./reports";

export interface GroupCount {
  label: string;
  count: number;
}

export interface DonationReport {
  donorsTotal: number;
  donorsByGroup: GroupCount[];
  donations: number;
  campaignsByStatus: GroupCount[];
  interests: number;
  /** Null until Module 13 (donor responses) lands. */
  responses: number | null;
}

export interface InventoryReport {
  batches: number;
  units: number;
  byStatus: GroupCount[];
  expiringUnits: number;
  lowStockRows: number;
}

export interface RequestReport {
  created: number;
  fulfilled: number;
  averageHoursToFulfilled: number | null;
  byStatus: GroupCount[];
  byUrgency: GroupCount[];
  byHospital: GroupCount[];
}

/** 16.2 / A-07: aggregate donation activity, never donor personal details. */
export async function loadDonationReport(range: ReportRange): Promise<DonationReport> {
  const [donors, groups, donations, campaigns, interests] = await Promise.all([
    query<{ count: string }>("SELECT count(*)::text AS count FROM donors WHERE deleted_at IS NULL"),
    query<{ blood_group: string; count: string }>(
      `SELECT blood_group, count(*)::text AS count
         FROM donors
        WHERE deleted_at IS NULL AND blood_group IS NOT NULL
        GROUP BY blood_group
        ORDER BY blood_group`,
    ),
    query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM donation_history
        WHERE donated_on >= $1::date AND donated_on <= $2::date`,
      [range.from, range.to],
    ),
    query<{ status: string; count: string }>(
      `SELECT status, count(*)::text AS count FROM campaigns GROUP BY status ORDER BY status`,
    ),
    query<{ count: string }>("SELECT count(*)::text AS count FROM campaign_interests"),
  ]);

  const hasResponses = await relationExists("request_responses");
  const responses = hasResponses
    ? await query<{ count: string }>("SELECT count(*)::text AS count FROM request_responses")
    : null;

  return {
    donorsTotal: Number(donors.rows[0]?.count ?? 0),
    donorsByGroup: groups.rows.map((row) => ({ label: row.blood_group, count: Number(row.count) })),
    donations: Number(donations.rows[0]?.count ?? 0),
    campaignsByStatus: campaigns.rows.map((row) => ({ label: row.status, count: Number(row.count) })),
    interests: Number(interests.rows[0]?.count ?? 0),
    responses: responses ? Number(responses.rows[0]?.count ?? 0) : null,
  };
}

/** Inventory tab of A-07, reusing the A-01 availability rules. */
export async function loadInventoryReport(): Promise<InventoryReport> {
  const [statusRows, consolidated] = await Promise.all([
    query<{ status: string; count: string; units: string }>(
      `SELECT status, count(*)::text AS count, coalesce(sum(units), 0)::text AS units
         FROM inventory_batches
        WHERE archived_at IS NULL
        GROUP BY status
        ORDER BY status`,
    ),
    loadConsolidatedInventory(),
  ]);

  return {
    batches: statusRows.rows.reduce((sum, row) => sum + Number(row.count), 0),
    units: statusRows.rows.reduce((sum, row) => sum + Number(row.units), 0),
    byStatus: statusRows.rows.map((row) => ({ label: row.status, count: Number(row.count) })),
    expiringUnits: consolidated.totals.reduce((sum, row) => sum + row.expiring, 0),
    lowStockRows: consolidated.totals.filter((row) => row.lowStock).length,
  };
}

/**
 * 16.1 / A-07: the request report. Member 5 owns the request tables, so this
 * returns null (and the page shows the "not available yet" state) until Module 10
 * has been merged. The column names below are the contract to agree with Member 5.
 */
export async function loadRequestReport(range: ReportRange): Promise<RequestReport | null> {
  if (!(await relationExists("requests"))) return null;

  const [totals, byStatus, byUrgency, byHospital] = await Promise.all([
    query<{ created: string; fulfilled: string; average_hours: string | null }>(
      `SELECT count(*)::text AS created,
              count(*) FILTER (WHERE status = 'fulfilled')::text AS fulfilled,
              round(avg(extract(epoch FROM (fulfilled_at - created_at)) / 3600)::numeric, 1)::text
                AS average_hours
         FROM requests
        WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz`,
      [range.fromIso, range.toExclusiveIso],
    ),
    query<{ status: string; count: string }>(
      `SELECT status, count(*)::text AS count
         FROM requests
        WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
        GROUP BY status ORDER BY status`,
      [range.fromIso, range.toExclusiveIso],
    ),
    query<{ urgency: string; count: string }>(
      `SELECT urgency, count(*)::text AS count
         FROM requests
        WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
        GROUP BY urgency ORDER BY urgency`,
      [range.fromIso, range.toExclusiveIso],
    ),
    query<{ name: string; count: string }>(
      `SELECT o.name, count(*)::text AS count
         FROM requests r
         JOIN organizations o ON o.id = r.hospital_organization_id
        WHERE r.created_at >= $1::timestamptz AND r.created_at < $2::timestamptz
        GROUP BY o.name ORDER BY count(*) DESC`,
      [range.fromIso, range.toExclusiveIso],
    ),
  ]);

  const row = totals.rows[0];
  return {
    created: Number(row?.created ?? 0),
    fulfilled: Number(row?.fulfilled ?? 0),
    averageHoursToFulfilled: row?.average_hours === null || row?.average_hours === undefined
      ? null
      : Number(row.average_hours),
    byStatus: byStatus.rows.map((entry) => ({ label: entry.status, count: Number(entry.count) })),
    byUrgency: byUrgency.rows.map((entry) => ({ label: entry.urgency, count: Number(entry.count) })),
    byHospital: byHospital.rows.map((entry) => ({ label: entry.name, count: Number(entry.count) })),
  };
}
