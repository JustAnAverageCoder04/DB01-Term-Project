import { getSession } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { isSameOrigin } from "@/lib/csrf";
import { badRequest, forbidden, json, readJson, unauthorized } from "@/lib/api";
import { createFlag } from "@/lib/admin/flags-data";
import { validateFlagInput } from "@/lib/admin/flags";

/**
 * POST /api/flags - A-05: a signed-in user reports a request, campaign or
 * organization with a reason. The request target is unavailable until Module 10.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();

  const session = await getSession();
  if (!session) return unauthorized();

  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest({ code: "invalid_request" });

  const validation = validateFlagInput(body);
  if (!validation.ok) return badRequest(validation.errors);

  const result = await createFlag({
    reporterUserId: session.user.id,
    entityType: validation.values.entityType as "request" | "campaign" | "organization",
    entityId: validation.values.entityId,
    reason: validation.values.reason,
  });

  if (!result.ok) {
    const status =
      result.code === "not_found"
        ? 404
        : 409;
    return json({ ok: false, error: { code: result.code } }, status);
  }

  await recordAudit({
    actorUserId: session.user.id,
    actorRole: session.user.role,
    action: "flag_created",
    entityType: "flag",
    entityId: result.id,
    details: {
      targetType: validation.values.entityType,
      targetId: validation.values.entityId,
      targetLabel: result.entityLabel,
      reason: validation.values.reason,
    },
  });

  return json({ ok: true, id: result.id });
}
