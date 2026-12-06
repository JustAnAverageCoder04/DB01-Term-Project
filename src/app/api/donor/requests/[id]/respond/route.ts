import { badRequest, json, readJson, serverError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { isUuid } from "@/lib/requests/rules";
import { donorGuard } from "@/lib/campaigns/guard";
import { getDonorByUserId } from "@/lib/donor/data";
import { respondToRequest } from "@/lib/matching/data";
import { isResponseAction } from "@/lib/matching/rules";

/**
 * POST /api/donor/requests/[id]/respond  { action: "willing" | "declined" | "withdraw" }  (FR-NOT-01)
 * Order: same-origin -> session -> role -> validation -> action -> audit.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await donorGuard(request);
  if ("response" in guard) return guard.response;
  const { id } = await ctx.params;
  if (!isUuid(id)) return json({ ok: false, error: { code: "not_found" } }, 404);
  const body = await readJson<{ action?: unknown }>(request);
  if (!body || !isResponseAction(body.action)) return badRequest([{ field: "action", message: "invalid" }]);

  try {
    const donor = await getDonorByUserId(guard.session.user.id);
    if (!donor) return json({ ok: false, error: { code: "not_found" } }, 404);
    const result = await respondToRequest({ donor, requestId: id, action: body.action });
    if (!result.ok) {
      if (result.code === "not_found") return json({ ok: false, error: { code: "not_found" } }, 404);
      return json({ ok: false, error: { code: result.code } }, 409);
    }
    await recordAudit({
      actorUserId: guard.session.user.id,
      actorRole: "donor",
      action: "donor_response_recorded",
      entityType: "request",
      entityId: id,
      details: { response: result.response, requestNumber: result.view.requestNumber },
    });
    return json({ ok: true, response: result.response, respondedAt: result.respondedAt });
  } catch (error) {
    console.error("[api/donor/requests/[id]/respond POST]", error);
    return serverError();
  }
}
