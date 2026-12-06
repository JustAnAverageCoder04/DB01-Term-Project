import { forbidden, json, unauthorized } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/csrf";
import { withdrawOffer } from "@/lib/offers/data";

/**
 * POST /api/bank/offers/[id]/withdraw - 12.4.
 *
 * Withdrawing releases the hold, so the units return to the batch's availability
 * (a `Reservation released` movement is recorded).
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
  if (!id) return json({ ok: false, error: { code: "invalid_request" } }, 400);

  try {
    const result = await withdrawOffer({
      organizationId: organization.id,
      actorUserId: session.user.id,
      offerId: id,
    });

    await recordAudit({
      actorUserId: session.user.id,
      actorRole: "blood_bank",
      action: "request_offer_withdrawn",
      entityType: "request",
      entityId: result.requestId,
      details: { organizationId: organization.id, offerId: id },
    });

    return json({ ok: true, redirect: "/bank/requests" });
  } catch (error) {
    const message = (error as Error).message;
    if (message === "offer_not_found") {
      return json({ ok: false, error: { code: "not_found" } }, 404);
    }
    if (message === "offer_not_active") {
      return json({ ok: false, error: { code: "not_active" } }, 409);
    }
    console.error("[api/bank/offers/:id/withdraw]", error);
    return json({ ok: false, error: { code: "server_error" } }, 500);
  }
}
