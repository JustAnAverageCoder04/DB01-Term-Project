import { getSession } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { isSameOrigin } from "@/lib/csrf";
import { badRequest, forbidden, json, readJson, unauthorized } from "@/lib/api";
import { validateAdminSettings } from "@/lib/admin/settings";
import { saveAdminSettings } from "@/lib/admin/settings-data";

/**
 * POST /api/admin/settings - A-08 administrator settings.
 *
 * All four settings rows (matching, monitoring, karachi_areas, compatibility)
 * are written together and the change is audited (FR-ADM-10 / NFR-MAIN-01).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();

  const session = await getSession();
  if (!session) return unauthorized();
  if (session.user.role !== "admin") return forbidden();

  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest({ code: "invalid_request" });

  const result = validateAdminSettings(body);
  if (!result.ok) return badRequest(result.errors);

  await saveAdminSettings(session.user.id, result.value);

  await recordAudit({
    actorUserId: session.user.id,
    actorRole: "admin",
    action: "settings_updated",
    entityType: "settings",
    details: {
      keys: ["matching", "monitoring", "karachi_areas", "compatibility"],
      matching: result.value.matching,
      monitoring: result.value.monitoring,
      areaCount: result.value.areas.length,
    },
  });

  return json({ ok: true });
}
