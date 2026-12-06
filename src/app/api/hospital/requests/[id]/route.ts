import { badRequest, json, readJson, serverError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { runMatchingSafely } from "@/lib/matching/data";
import {
  editRequest,
  getOwnRequest,
  loadBankOffers,
  loadHistory,
  loadWillingDonors,
  sweepExpiredRequests,
} from "@/lib/requests/data";
import { hospitalGuard } from "@/lib/requests/guard";
import { isUuid } from "@/lib/requests/rules";

/**
 * GET   /api/hospital/requests/[id] - H-05 detail: the request, its history, offers and willing donors.
 * PATCH /api/hospital/requests/[id] - H-06 edit quantity, urgency, needed-by and delivery date
 *                                      (FR-REQ-08, FR-REQ-10).
 *
 * A request of another hospital answers 404, exactly like a request that does not exist (A-12).
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await hospitalGuard(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  if (!isUuid(id)) return json({ ok: false, error: { code: "not_found" } }, 404);

  try {
    await sweepExpiredRequests();
    const found = await getOwnRequest(guard.organizationId, id);
    if (!found) return json({ ok: false, error: { code: "not_found" } }, 404);
    const [history, offers, donors] = await Promise.all([
      loadHistory(id),
      loadBankOffers(id),
      loadWillingDonors(id),
    ]);
    return json({ ok: true, request: found, history, offers, willingDonors: donors });
  } catch (error) {
    console.error("[api/hospital/requests/[id] GET]", error);
    return serverError();
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await hospitalGuard(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  if (!isUuid(id)) return json({ ok: false, error: { code: "not_found" } }, 404);

  const body = await readJson<Record<string, unknown>>(request);
  if (!body || typeof body !== "object") return badRequest({ code: "invalid_json" });

  try {
    await sweepExpiredRequests();
    const result = await editRequest({
      hospitalOrganizationId: guard.organizationId,
      requestId: id,
      userId: guard.session.user.id,
      body,
    });
    if (!result.ok) {
      if (result.code === "not_found") return json({ ok: false, error: { code: "not_found" } }, 404);
      if (result.code === "not_allowed") return json({ ok: false, error: { code: "not_allowed" } }, 409);
      return badRequest(
        (result.errors ?? []).map((error) => ({ field: error.field, message: error.code })),
      );
    }
    if (result.changes && result.changes.length > 0) {
      await recordAudit({
        actorUserId: guard.session.user.id,
        actorRole: guard.session.user.role,
        action: "request_edited",
        entityType: "request",
        entityId: id,
        details: { requestNumber: result.request.requestNumber, changes: result.changes },
      });
      // An edit (for example Planned -> Urgent) can make a request matchable; already-notified donors are never told twice.
      await runMatchingSafely(id);
    }
    return json({
      ok: true,
      changed: (result.changes ?? []).length,
      request: result.request,
      redirect: `/hospital/requests/${id}`,
    });
  } catch (error) {
    console.error("[api/hospital/requests/[id] PATCH]", error);
    return serverError();
  }
}
