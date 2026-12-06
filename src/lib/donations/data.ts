import "server-only";

import { query } from "@/lib/db";
import { findDonorByMobile } from "@/lib/donor/data";

/**
 * B-07 - record a donation at a verified blood bank (FR-DON-04 / A-19).
 *
 * The donor is identified by the registered mobile number. A donation record is
 * inserted with source `recorded_by_org`, the bank as the recording organization
 * and the bank name as the place. Duplicate records for the same donor, date and
 * bank are refused so re-submitting the form is harmless.
 */

export type RecordBankDonationResult =
  | { ok: true; donorName: string; donatedOn: string }
  | { ok: false; code: "donor_not_found" | "already_recorded" };

export async function recordBankDonation(input: {
  bankOrganizationId: string;
  actorUserId: string;
  donorPhone: string;
  donatedOn: string;
}): Promise<RecordBankDonationResult> {
  const donor = await findDonorByMobile(input.donorPhone);
  if (!donor) return { ok: false, code: "donor_not_found" };

  const organization = await query<{ name: string }>(
    "SELECT name FROM organizations WHERE id = $1",
    [input.bankOrganizationId],
  );
  const bankName = organization.rows[0]?.name ?? "Blood bank";

  const duplicate = await query<{ id: string }>(
    `SELECT id FROM donation_history
      WHERE donor_id = $1
        AND donated_on = $2::date
        AND recorded_by_organization_id = $3
        AND source = 'recorded_by_org'
      LIMIT 1`,
    [donor.id, input.donatedOn, input.bankOrganizationId],
  );
  if (duplicate.rows[0]) return { ok: false, code: "already_recorded" };

  await query(
    `INSERT INTO donation_history
       (donor_id, donated_on, place, source, recorded_by_organization_id)
     VALUES ($1, $2::date, $3, 'recorded_by_org', $4)`,
    [donor.id, input.donatedOn, bankName, input.bankOrganizationId],
  );

  return { ok: true, donorName: donor.name, donatedOn: input.donatedOn };
}
