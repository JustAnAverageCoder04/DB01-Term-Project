import { badRequest, json, readJson, serverError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { recordDonorOutcome } from "@/lib/requests/data";
import { hospitalGuard } from "@/lib/requests/guard";
import { isDonorOutcome, isUuid } from "@/lib/requests/rules";

/**
 * POST /api/hospital/requests/[id]/outcome - the H-05 outcome buttons for a willing donor.
 *   { "donorId": "...", "outcome": "contacted" | "donated" | "did_not_donate" }
 * Only a donor who responded Willing to this hospital's own request can be given an outcome (FR-DON-13).
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await hospitalGuard(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  if (!isUuid(id)) return json({ ok: false, error: { code: "not_found" } }, 404);

  const body = await readJson<Record<string, unknown>>(request);
  if (!body || typeof body !== "object") return badRequest({ code: "invalid_json" });
  const donorId = typeof body.donorId === "string" ? body.donorId : "";
  const outcome = typeof body.outcome === "string" ? body.outcome : "";
  if (!isUuid(donorId)) return badRequest([{ field: "donorId", message: "invalid" }]);
  if (!isDonorOutcome(outcome)) return badRequest([{ field: "outcome", message: "invalid" }]);

  try {
    const result = await recordDonorOutcome({
      hospitalOrganizationId: guard.organizationId,
      requestId: id,
      donorId,
      userId: guard.session.user.id,
      outcome,
    });
    if (!result.ok) {
      return json(
        { ok: false, error: { code: result.code } },
        result.code === "not_found" ? 404 : 409,
      );
    }
    await recordAudit({
      actorUserId: guard.session.user.id,
      actorRole: guard.session.user.role,
      action: "request_outcome_recorded",
      entityType: "request",
      entityId: id,
      details: { outcome },
    });
    return json({ ok: true, outcome });
  } catch (error) {
    console.error("[api/hospital/requests/[id]/outcome]", error);
    return serverError();
  }
}
