import { badRequest, json, readJson, serverError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import {
  cancelRequest,
  markFulfilled,
  markPartial,
  sweepExpiredRequests,
  type StatusResult,
} from "@/lib/requests/data";
import { hospitalGuard } from "@/lib/requests/guard";
import { isUuid, validateCancelReason } from "@/lib/requests/rules";
import { releaseOffersForClosedRequests } from "@/lib/offers/data";

/**
 * POST /api/hospital/requests/[id]/status - the H-05 / H-06 status actions (FR-REQ-03, A-15).
 *   { "action": "partial",   "unitsReceived": 2 }
 *   { "action": "fulfilled" }
 *   { "action": "cancel",    "reason": "Blood received from another source" }
 * Every change is recorded in the request history with its time and user. A closed request answers 409.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await hospitalGuard(request);
  if ("response" in guard) return guard.response;
  const { id } = await context.params;
  if (!isUuid(id)) return json({ ok: false, error: { code: "not_found" } }, 404);

  const body = await readJson<Record<string, unknown>>(request);
  if (!body || typeof body !== "object") return badRequest({ code: "invalid_json" });
  const action = typeof body.action === "string" ? body.action : "";
  if (!["partial", "fulfilled", "cancel"].includes(action)) {
    return badRequest([{ field: "action", message: "invalid" }]);
  }

  const base = {
    hospitalOrganizationId: guard.organizationId,
    requestId: id,
    userId: guard.session.user.id,
  };

  try {
    await sweepExpiredRequests();
    let result: StatusResult;
    if (action === "partial") {
      result = await markPartial({ ...base, unitsReceived: body.unitsReceived });
    } else if (action === "fulfilled") {
      result = await markFulfilled(base);
    } else {
      const reason = validateCancelReason(body.reason);
      if (!reason.ok) {
        return badRequest(reason.errors.map((error) => ({ field: error.field, message: error.code })));
      }
      result = await cancelRequest({ ...base, reason: reason.reason });
    }

    if (!result.ok) {
      if (result.code === "not_found") return json({ ok: false, error: { code: "not_found" } }, 404);
      if (result.code === "not_allowed") return json({ ok: false, error: { code: "not_allowed" } }, 409);
      return badRequest(
        (result.errors ?? []).map((error) => ({ field: error.field, message: error.code })),
      );
    }

    await recordAudit({
      actorUserId: guard.session.user.id,
      actorRole: guard.session.user.role,
      action: action === "cancel" ? "request_cancelled" : "request_status_changed",
      entityType: "request",
      entityId: id,
      details: {
        requestNumber: result.request.requestNumber,
        to: result.request.status,
        unitsReceived: result.request.unitsReceived,
        ...(action === "cancel" ? { reason: result.request.cancelReason } : {}),
      },
    });

    // 12.4: releasing here (not on the next read) means H-05 never renders an
    // offer against a request that was just closed.
    if (result.request.status === "cancelled" || result.request.status === "fulfilled") {
      await releaseOffersForClosedRequests();
    }

    return json({
      ok: true,
      status: result.request.status,
      request: result.request,
      redirect: `/hospital/requests/${id}`,
    });
  } catch (error) {
    console.error("[api/hospital/requests/[id]/status]", error);
    return serverError();
  }
}
