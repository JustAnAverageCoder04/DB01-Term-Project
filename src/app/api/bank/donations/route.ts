import { badRequest, forbidden, json, readJson, unauthorized } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { getSession } from "@/lib/auth/session";
import { isSameOrigin } from "@/lib/csrf";
import { recordBankDonation } from "@/lib/donations/data";
import { validateBankDonationInput } from "@/lib/donations/rules";

/**
 * POST /api/bank/donations - B-07 (FR-DON-04).
 * A verified blood bank records that a registered donor gave blood.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();

  const session = await getSession();
  if (!session) return unauthorized();
  if (session.user.role !== "blood_bank") return forbidden();
  const organization = session.user.organization;
  if (!organization || organization.verificationStatus !== "verified") return forbidden();

  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest({ code: "invalid_request" });

  const validation = validateBankDonationInput(body);
  if (!validation.ok) {
    return badRequest(validation.errors.map((error) => ({ field: error.field, message: error.message })));
  }

  const result = await recordBankDonation({
    bankOrganizationId: organization.id,
    actorUserId: session.user.id,
    donorPhone: validation.values.donorPhone,
    donatedOn: validation.values.donatedOn,
  });

  if (!result.ok) {
    if (result.code === "donor_not_found") {
      return badRequest([{ field: "donorPhone", message: "bank.record.error.donorNotFound" }]);
    }
    return badRequest([{ field: "donatedOn", message: "bank.record.error.alreadyRecorded" }]);
  }

  await recordAudit({
    actorUserId: session.user.id,
    actorRole: "blood_bank",
    action: "donation_recorded",
    entityType: "donor",
    details: {
      organizationId: organization.id,
      donatedOn: result.donatedOn,
    },
  });

  return json({ ok: true, donorName: result.donorName });
}
