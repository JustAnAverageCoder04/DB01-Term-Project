import { badRequest, json, readJson, serverError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { donorGuard } from "@/lib/campaigns/guard";
import { setAvailability } from "@/lib/matching/data";

/** PATCH /api/donor/availability  { availability: "available" | "not_available" }  (D-01 toggle, 13.10) */
export async function PATCH(request: Request) {
  const guard = await donorGuard(request);
  if ("response" in guard) return guard.response;
  const body = await readJson<{ availability?: unknown }>(request);
  if (!body || (body.availability !== "available" && body.availability !== "not_available")) {
    return badRequest([{ field: "availability", message: "invalid" }]);
  }
  try {
    const ok = await setAvailability(guard.session.user.id, body.availability);
    if (!ok) return json({ ok: false, error: { code: "not_found" } }, 404);
    await recordAudit({
      actorUserId: guard.session.user.id,
      actorRole: "donor",
      action: "donor_availability_changed",
      entityType: "donor",
      details: { availability: body.availability },
    });
    return json({ ok: true, availability: body.availability });
  } catch (error) {
    console.error("[api/donor/availability PATCH]", error);
    return serverError();
  }
}
