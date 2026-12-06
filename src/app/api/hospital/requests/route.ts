import { badRequest, json, readJson, serverError } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { runMatchingSafely } from "@/lib/matching/data";
import { createRequest, listOwnRequests, sweepExpiredRequests } from "@/lib/requests/data";
import { hospitalGuard } from "@/lib/requests/guard";
import { normalizeFilter, validateRequestInput } from "@/lib/requests/rules";

/**
 * GET  /api/hospital/requests?status=open   - H-07 list (FR-REQ-09).
 * POST /api/hospital/requests               - H-03 create (FR-REQ-01, FR-REQ-10, UC-04).
 *
 * Order: same origin (POST) -> signed in -> hospital + Verified organization -> validation -> action ->
 * audit. A hospital only ever sees and creates its own requests.
 */
export async function GET(request: Request) {
  const guard = await hospitalGuard(request);
  if ("response" in guard) return guard.response;

  try {
    await sweepExpiredRequests();
    const url = new URL(request.url);
    const filter = normalizeFilter(url.searchParams.get("status"));
    const list = await listOwnRequests(guard.organizationId, filter);
    return json({ ok: true, filter, total: list.total, active: list.active, history: list.history });
  } catch (error) {
    console.error("[api/hospital/requests GET]", error);
    return serverError();
  }
}

export async function POST(request: Request) {
  const guard = await hospitalGuard(request);
  if ("response" in guard) return guard.response;

  const body = await readJson<Record<string, unknown>>(request);
  if (!body || typeof body !== "object") return badRequest({ code: "invalid_json" });

  const validation = validateRequestInput(body);
  if (!validation.ok) {
    return badRequest(validation.errors.map((error) => ({ field: error.field, message: error.code })));
  }

  try {
    const created = await createRequest({
      hospitalOrganizationId: guard.organizationId,
      userId: guard.session.user.id,
      values: validation.values,
    });
    if (!created.ok) {
      return badRequest([{ field: "collectionBankId", message: "invalid" }]);
    }
    await recordAudit({
      actorUserId: guard.session.user.id,
      actorRole: guard.session.user.role,
      action: "request_created",
      entityType: "request",
      entityId: created.id,
      details: {
        requestNumber: created.requestNumber,
        bloodGroup: validation.values.bloodGroup,
        component: validation.values.component,
        units: validation.values.units,
        urgency: validation.values.urgency,
        deliveryDate: validation.values.deliveryDate,
      },
    });
    // FR-DON-07: Critical and Urgent requests are matched at once (Planned requests are ignored).
    await runMatchingSafely(created.id);
    return json(
      {
        ok: true,
        id: created.id,
        requestNumber: created.requestNumber,
        redirect: `/hospital/requests/${created.id}/match`,
      },
      201,
    );
  } catch (error) {
    console.error("[api/hospital/requests POST]", error);
    return serverError();
  }
}
