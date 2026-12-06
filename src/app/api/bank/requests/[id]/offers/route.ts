import { badRequest, forbidden, json, readJson, unauthorized } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/csrf";
import { createOffer, listReservableBatches } from "@/lib/offers/data";
import { validateOfferInput } from "@/lib/offers/rules";
import { getRequestById } from "@/lib/requests/data";

/**
 * POST /api/bank/requests/[id]/offers - 12.1/12.2/12.3.
 *
 * A verified blood bank offers units against an Open or Partially Fulfilled
 * request, optionally reserving them from one of its batches.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSameOrigin(request)) return forbidden();

  const session = await getSession();
  if (!session) return unauthorized();
  if (session.user.role !== "blood_bank") return forbidden();

  const organization = session.user.organization;
  if (!organization || organization.verificationStatus !== "verified") return forbidden();

  const { id } = await context.params;
  if (!id) return badRequest({ code: "invalid_request" });

  const hospitalRequest = await getRequestById(id);
  if (!hospitalRequest) {
    return json({ ok: false, error: { code: "not_found" } }, 404);
  }

  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest({ code: "invalid_request" });

  const batchId = typeof body.batchId === "string" ? body.batchId.trim() : "";
  const batches = await listReservableBatches(
    organization.id,
    hospitalRequest.bloodGroup,
    hospitalRequest.component,
  );
  const batch = batches.find((candidate) => candidate.id === batchId);
  const available = batches.reduce((total, candidate) => total + candidate.available, 0);

  const validation = validateOfferInput(
    {
      units:
        typeof body.units === "number" || typeof body.units === "string"
          ? body.units
          : undefined,
      reserveUnits:
        typeof body.reserveUnits === "number" || typeof body.reserveUnits === "string"
          ? body.reserveUnits
          : undefined,
      batchId,
    },
    {
      available,
      batchAvailable: batch ? batch.available : 0,
    },
  );

  if (!validation.ok) {
    return badRequest(
      validation.errors.map((error) => ({ field: error.field, message: error.code })),
    );
  }

  try {
    const created = await createOffer({
      organizationId: organization.id,
      actorUserId: session.user.id,
      requestId: id,
      units: validation.values.units,
      reserveUnits: validation.values.reserveUnits,
      batchId: validation.values.batchId,
      note: typeof body.note === "string" ? body.note.trim() || null : null,
    });

    await recordAudit({
      actorUserId: session.user.id,
      actorRole: "blood_bank",
      action: "request_offer_created",
      entityType: "request",
      entityId: id,
      details: {
        organizationId: organization.id,
        offerId: created.offerId,
        units: validation.values.units,
        reservedUnits: validation.values.reserveUnits,
        batchId: validation.values.batchId,
      },
    });

    return json({ ok: true, redirect: "/bank/requests" });
  } catch (error) {
    const message = (error as Error).message;
    // A concurrent second offer trips the partial unique index.
    if ((error as { code?: string }).code === "23505") {
      return badRequest([{ field: "units", message: "bank.offer.error.exists" }]);
    }
    if (message === "request_closed") {
      return badRequest([{ field: "units", message: "bank.offer.error.closed" }]);
    }
    if (message === "offer_exists") {
      return badRequest([{ field: "units", message: "bank.offer.error.exists" }]);
    }
    if (message === "not_enough_offer" || message === "too_many_units") {
      return badRequest([{ field: "units", message: "bank.offer.error.tooMany" }]);
    }
    if (message === "not_enough_units") {
      return badRequest([{ field: "reserveUnits", message: "bank.offer.error.batchAvailable" }]);
    }
    if (message === "batch_not_found") {
      return badRequest([{ field: "batchId", message: "bank.offer.error.batch" }]);
    }
    console.error("[api/bank/requests/:id/offers]", error);
    return json({ ok: false, error: { code: "server_error" } }, 500);
  }
}
