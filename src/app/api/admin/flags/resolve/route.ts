import { getSession } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { isSameOrigin } from "@/lib/csrf";
import { badRequest, forbidden, json, readJson, unauthorized } from "@/lib/api";
import { createNotification, notifyOrganizationDecision } from "@/lib/notifications";
import { query } from "@/lib/db";
import { resolveFlag } from "@/lib/admin/flags-data";
import { validateFlagResolution } from "@/lib/admin/flags";
import { notifyRequestHidden } from "@/lib/requests/data";

/** A-05: notify the organizer when a flagged campaign is hidden/cancelled. */
async function notifyCampaignHidden(organizationId: string, label: string, reason: string): Promise<void> {
  const { rows } = await query<{ id: string }>(
    "SELECT id FROM users WHERE organization_id = $1 AND status = 'active'",
    [organizationId],
  );
  for (const user of rows) {
    await createNotification({
      userId: user.id,
      category: "campaign",
      titleEn: "Campaign cancelled",
      titleUr: "مہم منسوخ کر دی گئی",
      bodyEn: `Your campaign "${label}" was cancelled after a report. Reason: ${reason}`,
      bodyUr: `آپ کی مہم "${label}" رپورٹ کے بعد منسوخ کر دی گئی۔ وجہ: ${reason}`,
      link: "/organizer/campaigns",
    });
  }
}

/**
 * POST /api/admin/flags/resolve - A-05.
 *
 * hide: cancel the campaign, or suspend the organization, with a reason.
 * dismiss: close the flag without changing the content.
 * Hiding a request cancels it (Module 10) and notifies the hospital.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();

  const session = await getSession();
  if (!session) return unauthorized();
  if (session.user.role !== "admin") return forbidden();

  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest({ code: "invalid_request" });

  const validation = validateFlagResolution(body);
  if (!validation.ok) return badRequest(validation.errors);

  const result = await resolveFlag({
    flagId: validation.values.flagId,
    action: validation.values.action as "hide" | "dismiss",
    reason: validation.values.reason,
    adminUserId: session.user.id,
  });

  if (!result.ok) {
    const status = result.code === "not_found" ? 404 : 409;
    return json({ ok: false, error: { code: result.code } }, status);
  }

  if (result.action === "hide") {
    await recordAudit({
      actorUserId: session.user.id,
      actorRole: "admin",
      action: "flag_resolved",
      entityType: "flag",
      details: {
        targetType: result.entityType,
        targetId: result.entityId,
        targetLabel: result.entityLabel,
        reason: validation.values.reason,
      },
    });
    await recordAudit({
      actorUserId: session.user.id,
      actorRole: "admin",
      action: "content_hidden",
      entityType: result.entityType,
      entityId: result.entityId,
      details: { reason: validation.values.reason, via: "flag" },
    });

    try {
      if (result.entityType === "campaign" && result.organizationId) {
        await notifyCampaignHidden(
          result.organizationId,
          result.entityLabel,
          validation.values.reason,
        );
      } else if (result.entityType === "organization") {
        await notifyOrganizationDecision(result.entityId, "suspended", validation.values.reason);
      } else if (result.entityType === "request") {
        // Member 5, Module 10: tell the hospital (and the donors and banks that were notified).
        await notifyRequestHidden(result.entityId, validation.values.reason);
      }
    } catch (error) {
      // The hide is already committed; a notification failure must not undo it.
      console.error("[admin/flags/resolve] notification failed", error);
    }
  } else {
    await recordAudit({
      actorUserId: session.user.id,
      actorRole: "admin",
      action: "flag_dismissed",
      entityType: "flag",
      details: {
        targetType: result.entityType,
        targetId: result.entityId,
        targetLabel: result.entityLabel,
        reason: validation.values.reason || null,
      },
    });
  }

  return json({ ok: true, action: result.action });
}
