import "server-only";

import { query } from "@/lib/db";
import type { AuditFilter } from "./audit";

export interface AuditRow {
  id: string;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
  total: string;
}

/**
 * A-06: the audit log with the wireframe's filters. The count comes from a
 * window function so one query returns both the page and the total.
 */
export async function listAuditEntries(
  filter: AuditFilter,
): Promise<{ rows: AuditRow[]; total: number }> {
  const offset = (filter.page - 1) * filter.pageSize;
  const { rows } = await query<AuditRow>(
    `SELECT a.id,
            u.full_name AS actor_name,
            a.actor_role,
            a.action,
            a.entity_type,
            a.entity_id,
            a.details,
            a.ip_address,
            a.created_at,
            (count(*) OVER ())::text AS total
       FROM audit_log a
       LEFT JOIN users u ON u.id = a.actor_user_id
      WHERE ($1 = '' OR a.action = $1)
        AND ($2 = '' OR a.actor_role = $2)
        AND ($3 = ''
             OR u.full_name ILIKE $3
             OR a.action ILIKE $3
             OR coalesce(a.entity_type, '') ILIKE $3
             OR a.details::text ILIKE $3)
        AND ($4::timestamptz IS NULL OR a.created_at >= $4::timestamptz)
        AND ($5::timestamptz IS NULL OR a.created_at < ($5::timestamptz + interval '1 day'))
      ORDER BY a.created_at DESC
      LIMIT $6 OFFSET $7`,
    [
      filter.action,
      filter.role,
      filter.q,
      filter.from || null,
      filter.to || null,
      filter.pageSize,
      offset,
    ],
  );
  return { rows, total: Number(rows[0]?.total ?? 0) };
}

export async function listAuditActions(): Promise<string[]> {
  const { rows } = await query<{ action: string }>(
    "SELECT DISTINCT action FROM audit_log ORDER BY action",
  );
  return rows.map((row) => row.action);
}
