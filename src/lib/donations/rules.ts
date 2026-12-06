/**
 * B-07 - record a donation at a blood bank (FR-DON-04).
 *
 * Framework-free validation so it can be unit-tested directly. The organisation
 * identifies the donor by the registered mobile number and records the date of a
 * donation that already took place; only the fact that a donation happened is
 * stored, never any medical detail (A-19, DR-02).
 */

import { isIsoDate, todayInKarachi } from "../donor/rules";
import { normalizeMobile } from "../validation";

export interface BankDonationValues {
  donorPhone: string;
  donatedOn: string;
}

export type BankDonationValidation =
  | { ok: true; values: BankDonationValues }
  | { ok: false; errors: { field: string; message: string }[] };

export function validateBankDonationInput(
  input: Record<string, unknown>,
  now: Date = new Date(),
): BankDonationValidation {
  const errors: { field: string; message: string }[] = [];

  const rawPhone = typeof input.donorPhone === "string" ? input.donorPhone.trim() : "";
  const donorPhone = rawPhone ? normalizeMobile(rawPhone) : null;
  if (!donorPhone) errors.push({ field: "donorPhone", message: "bank.record.error.phone" });

  const donatedOn = typeof input.donatedOn === "string" ? input.donatedOn.trim() : "";
  if (donatedOn === "" || !isIsoDate(donatedOn)) {
    errors.push({ field: "donatedOn", message: "bank.record.error.dateInvalid" });
  } else if (donatedOn > todayInKarachi(now)) {
    errors.push({ field: "donatedOn", message: "bank.record.error.dateFuture" });
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, values: { donorPhone: donorPhone as string, donatedOn } };
}
