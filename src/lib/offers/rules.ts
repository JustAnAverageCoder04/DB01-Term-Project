/**
 * Module 12 rules - bank offers against hospital requests.
 *
 * Pure functions only, so the offer validation can be unit-tested without a
 * database. The status vocabulary follows the contract in
 * docs/member-5/MODULE-10-HOSPITAL-REQUESTS.md §8.
 */

import { toDate, type InventoryFieldError } from "../inventory/rules";

export const MAX_OFFER_UNITS = 100;

export const OFFER_STATUSES = ["offered", "reserved", "withdrawn", "released"] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

/** Statuses that still count as a live commitment from the bank. */
export const ACTIVE_OFFER_STATUSES: readonly OfferStatus[] = ["offered", "reserved"];

export function isActiveOfferStatus(value: string): value is OfferStatus {
  return (ACTIVE_OFFER_STATUSES as readonly string[]).includes(value);
}

/**
 * 12.2: a bank may only offer against a request that is still open (or partially
 * fulfilled) and whose needed-by time has not passed.
 */
export function canOffer(
  status: string,
  neededBy: Date | string,
  now: Date = new Date(),
): boolean {
  if (status !== "open" && status !== "partially_fulfilled") return false;
  const due = toDate(neededBy);
  return due !== null && due.getTime() > now.getTime();
}

/** Units the hospital still needs. */
export function remainingNeed(units: number, unitsReceived: number): number {
  return Math.max(0, units - unitsReceived);
}

export interface OfferInput {
  units?: string | number;
  reserveUnits?: string | number;
  batchId?: string | null;
}

export interface OfferValues {
  units: number;
  /** 0 means "offer only, no inventory reservation". */
  reserveUnits: number;
  batchId: string | null;
}

export type OfferValidation =
  | { ok: true; values: OfferValues }
  | { ok: false; errors: InventoryFieldError[] };

/**
 * 12.1 / 12.2: validates an offer.
 *
 * `available` is how many units this bank holds for the request's group and
 * component, so a bank may offer more than the request still needs (it can be
 * useful when a hospital may want replacements), but never more than it has.
 * `batchAvailable` is the free quantity of the chosen batch, when reserving.
 */
export function validateOfferInput(
  input: OfferInput,
  options: { available: number; batchAvailable?: number | null },
): OfferValidation {
  const units = Number(input.units ?? "");
  const rawReserve = input.reserveUnits;
  const reserveUnits =
    rawReserve === undefined || rawReserve === null || String(rawReserve).trim() === ""
      ? 0
      : Number(rawReserve);
  const batchId = (input.batchId ?? "").trim() || null;

  const errors: InventoryFieldError[] = [];

  if (!Number.isInteger(units) || units < 1 || units > MAX_OFFER_UNITS) {
    errors.push({ field: "units", code: "bank.offer.error.units" });
  } else if (units > options.available) {
    errors.push({ field: "units", code: "bank.offer.error.tooMany" });
  }

  if (!Number.isInteger(reserveUnits) || reserveUnits < 0) {
    errors.push({ field: "reserveUnits", code: "bank.offer.error.reserve" });
  } else if (reserveUnits > 0) {
    if (!batchId) {
      errors.push({ field: "batchId", code: "bank.offer.error.batch" });
    } else if (Number.isInteger(units) && reserveUnits > units) {
      // You cannot set aside more than you are offering.
      errors.push({ field: "reserveUnits", code: "bank.offer.error.reserve" });
    } else if (
      options.batchAvailable !== undefined &&
      options.batchAvailable !== null &&
      reserveUnits > options.batchAvailable
    ) {
      errors.push({ field: "reserveUnits", code: "bank.offer.error.batchAvailable" });
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    values: {
      units,
      reserveUnits,
      batchId: reserveUnits > 0 ? batchId : null,
    },
  };
}
