import "server-only";

import { query, transaction } from "@/lib/db";
import { relationExists } from "./db-utils";
import type { FlagAction, FlagEntityType } from "./flags";

export interface FlagRow {
  id: string;
  reporter_user_id: string | null;
  reporter_name: string | null;
  entity_type: FlagEntityType;
  entity_id: string;
  entity_label: string;
  reason: string;
  status: "open" | "hidden" | "dismissed";
  reviewed_by: string | null;
  reviewed_at: string | null;
  resolution_reason: string | null;
  created_at: string;
}

export type CreateFlagResult =
  | { ok: true; id: string; entityLabel: string }
  | { ok: false; code: "not_found" | "not_visible" | "already_flagged" | "request_module_unavailable" };

/**
 * A-05: resolve the target, store the label with the flag (so the admin queue
 * never depends on another module's table) and reject duplicate open reports.
 */
export async function createFlag(input: {
  reporterUserId: string;
  entityType: FlagEntityType;
  entityId: string;
  reason: string;
}): Promise<CreateFlagResult> {
  let label: string | null = null;

  if (input.entityType === "campaign") {
    const { rows } = await query<{ title_en: string; status: string }>(
      "SELECT title_en, status FROM campaigns WHERE id::text = $1",
      [input.entityId],
    );
    const campaign = rows[0];
    if (!campaign) return { ok: false, code: "not_found" };
    if (campaign.status !== "approved") return { ok: false, code: "not_visible" };
    label = campaign.title_en;
  } else if (input.entityType === "organization") {
    const { rows } = await query<{ name: string; verification_status: string }>(
      "SELECT name, verification_status FROM organizations WHERE id::text = $1",
      [input.entityId],
    );
    const organization = rows[0];
    if (!organization) return { ok: false, code: "not_found" };
    if (organization.verification_status !== "verified") return { ok: false, code: "not_visible" };
    label = organization.name;
  } else {
    // The request table belongs to Module 10 (Member 5); until it lands the
    // request target is refused with a clear code instead of a 500.
    if (!(await relationExists("requests"))) {
      return { ok: false, code: "request_module_unavailable" };
    }
    const { rows } = await query<{ request_number: string; status: string }>(
      "SELECT request_number, status FROM requests WHERE id::text = $1",
      [input.entityId],
    );
    const request = rows[0];
    if (!request) return { ok: false, code: "not_found" };
    if (!["open", "partially_fulfilled"].includes(request.status)) {
      return { ok: false, code: "not_visible" };
    }
    label = request.request_number;
  }

  const duplicate = await query<{ id: string }>(
    `SELECT id FROM flags
      WHERE reporter_user_id = $1 AND entity_type = $2 AND entity_id = $3 AND status = 'open'`,
    [input.reporterUserId, input.entityType, input.entityId],
  );
  if (duplicate.rows.length > 0) return { ok: false, code: "already_flagged" };

  const inserted = await query<{ id: string }>(
    `INSERT INTO flags (reporter_user_id, entity_type, entity_id, entity_label, reason)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [input.reporterUserId, input.entityType, input.entityId, label, input.reason],
  );
  return { ok: true, id: inserted.rows[0].id, entityLabel: label };
}

/** A-05 admin queue: oldest open flag first. */
export async function listOpenFlags(): Promise<FlagRow[]> {
  const { rows } = await query<FlagRow>(
    `SELECT f.id, f.reporter_user_id, u.full_name AS reporter_name,
            f.entity_type, f.entity_id, f.entity_label, f.reason, f.status,
            f.reviewed_by, f.reviewed_at, f.resolution_reason, f.created_at
       FROM flags f
       LEFT JOIN users u ON u.id = f.reporter_user_id
      WHERE f.status = 'open'
      ORDER BY f.created_at ASC
      LIMIT 100`,
  );
  return rows;
}

export type ResolveFlagResult =
  | {
      ok: true;
      action: FlagAction;
      entityType: FlagEntityType;
      entityId: string;
      entityLabel: string;
      organizationId: string | null;
    }
  | {
      ok: false;
      code: "not_found" | "already_resolved" | "not_hideable" | "request_module_unavailable";
    };

/**
 * A-05: hide/cancel the flagged content or dismiss the flag. The flag and the
 * content change in one transaction; notifications and audit happen afterwards.
 */
export async function resolveFlag(input: {
  flagId: string;
  action: FlagAction;
  reason: string;
  adminUserId: string;
}): Promise<ResolveFlagResult> {
  return transaction(async (tx) => {
    const found = await tx.query<FlagRow>(
      `SELECT id, reporter_user_id, NULL::text AS reporter_name, entity_type, entity_id,
              entity_label, reason, status, reviewed_by, reviewed_at, resolution_reason, created_at
         FROM flags WHERE id = $1 FOR UPDATE`,
      [input.flagId],
    );
    const flag = found.rows[0];
    if (!flag) return { ok: false, code: "not_found" };
    if (flag.status !== "open") return { ok: false, code: "already_resolved" };

    if (input.action === "dismiss") {
      await tx.query(
        `UPDATE flags
            SET status = 'dismissed', reviewed_by = $2, reviewed_at = now(),
                resolution_reason = $3
          WHERE id = $1`,
        [input.flagId, input.adminUserId, input.reason || null],
      );
      return {
        ok: true,
        action: "dismiss",
        entityType: flag.entity_type,
        entityId: flag.entity_id,
        entityLabel: flag.entity_label,
        organizationId: null,
      };
    }

    let organizationId: string | null = null;

    if (flag.entity_type === "campaign") {
      const updated = await tx.query<{ organization_id: string }>(
        `UPDATE campaigns
            SET status = 'cancelled', cancelled_at = now(), updated_at = now()
          WHERE id::text = $1 AND status IN ('approved', 'pending_approval')
          RETURNING organization_id`,
        [flag.entity_id],
      );
      if (updated.rows.length === 0) return { ok: false, code: "not_hideable" };
      organizationId = updated.rows[0].organization_id;
    } else if (flag.entity_type === "organization") {
      const updated = await tx.query<{ id: string }>(
        `UPDATE organizations
            SET verification_status = 'suspended', status_reason = $2, updated_at = now()
          WHERE id::text = $1 AND verification_status = 'verified'
          RETURNING id`,
        [flag.entity_id, input.reason],
      );
      if (updated.rows.length === 0) return { ok: false, code: "not_hideable" };
      await tx.query(
        `INSERT INTO verification_history (organization_id, admin_user_id, decision, reason)
         VALUES ($1, $2, 'suspended', $3)`,
        [flag.entity_id, input.adminUserId, input.reason],
      );
      organizationId = flag.entity_id;
    } else {
      // Member 5, Module 10: hiding a request cancels it (status, time, reason) and records the change in
      // the request's own history, exactly like a cancellation by the hospital. The table check uses the
      // transaction's own connection, so it stays safe on a database that has not applied 011 yet.
      const exists = await tx.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'requests'
         ) AS exists`,
      );
      if (!exists.rows[0]?.exists) return { ok: false, code: "request_module_unavailable" };

      const current = await tx.query<{ status: string }>(
        "SELECT status FROM requests WHERE id::text = $1 FOR UPDATE",
        [flag.entity_id],
      );
      const fromStatus = current.rows[0]?.status;
      const updated = await tx.query<{ id: string; hospital_organization_id: string }>(
        `UPDATE requests
            SET status = 'cancelled',
                cancelled_at = now(),
                cancel_reason = $2,
                updated_at = now()
          WHERE id::text = $1
            AND status IN ('open', 'partially_fulfilled')
          RETURNING id, hospital_organization_id`,
        [flag.entity_id, input.reason],
      );
      if (updated.rows.length === 0) return { ok: false, code: "not_hideable" };
      await tx.query(
        `INSERT INTO request_history (request_id, event, from_status, to_status, reason, details, actor_user_id)
         VALUES ($1, 'status_changed', $2, 'cancelled', $3, '{"hiddenByAdministrator": true}'::jsonb, $4)`,
        [updated.rows[0].id, fromStatus, input.reason, input.adminUserId],
      );
      organizationId = updated.rows[0].hospital_organization_id;
    }

    // Hide every open flag on the same content, not only the one being reviewed.
    await tx.query(
      `UPDATE flags
          SET status = 'hidden', reviewed_by = $1, reviewed_at = now(),
              resolution_reason = $2
        WHERE entity_type = $3 AND entity_id = $4 AND status = 'open'`,
      [input.adminUserId, input.reason, flag.entity_type, flag.entity_id],
    );

    return {
      ok: true,
      action: "hide",
      entityType: flag.entity_type,
      entityId: flag.entity_id,
      entityLabel: flag.entity_label,
      organizationId,
    };
  });
}
