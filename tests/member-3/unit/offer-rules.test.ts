/**
 * Member 3 - Module 12 unit tests: offer rules.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  canOffer,
  isActiveOfferStatus,
  remainingNeed,
  validateOfferInput,
} from "../../../src/lib/offers/rules.ts";

const NOW = new Date("2026-12-05T12:00:00+05:00");

function hoursFromNow(hours: number): Date {
  return new Date(NOW.getTime() + hours * 60 * 60 * 1000);
}

describe("canOffer - 12.2", () => {
  test("open and partially fulfilled requests with time left can receive offers", () => {
    assert.equal(canOffer("open", hoursFromNow(24), NOW), true);
    assert.equal(canOffer("partially_fulfilled", hoursFromNow(1), NOW), true);
  });

  test("final requests and passed deadlines cannot", () => {
    assert.equal(canOffer("fulfilled", hoursFromNow(24), NOW), false);
    assert.equal(canOffer("cancelled", hoursFromNow(24), NOW), false);
    assert.equal(canOffer("expired", hoursFromNow(24), NOW), false);
    assert.equal(canOffer("open", hoursFromNow(-1), NOW), false);
  });
});

describe("remainingNeed", () => {
  test("subtracts the units already received and never goes negative", () => {
    assert.equal(remainingNeed(4, 0), 4);
    assert.equal(remainingNeed(4, 3), 1);
    assert.equal(remainingNeed(4, 5), 0);
  });
});

describe("isActiveOfferStatus", () => {
  test("only offered and reserved count as live commitments", () => {
    assert.equal(isActiveOfferStatus("offered"), true);
    assert.equal(isActiveOfferStatus("reserved"), true);
    assert.equal(isActiveOfferStatus("withdrawn"), false);
    assert.equal(isActiveOfferStatus("released"), false);
  });
});

describe("validateOfferInput - 12.1 / 12.2 / 12.3", () => {
  test("accepts an offer with no reservation", () => {
    const result = validateOfferInput({ units: "2" }, { available: 6 });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.values.units, 2);
    assert.equal(result.values.reserveUnits, 0);
    assert.equal(result.values.batchId, null);
  });

  test("accepts an offer that reserves units from a batch", () => {
    const result = validateOfferInput(
      { units: "2", reserveUnits: "2", batchId: "batch-1" },
      { available: 6, batchAvailable: 6 },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.values.reserveUnits, 2);
    assert.equal(result.values.batchId, "batch-1");
  });

  test("allows offering more than the request still needs", () => {
    // A bank may offer its spare units; only its own stock caps the offer.
    const result = validateOfferInput({ units: "5" }, { available: 6 });
    assert.equal(result.ok, true);
  });

  test("rejects zero or missing units", () => {
    assert.equal(validateOfferInput({ units: "0" }, { available: 6 }).ok, false);
    assert.equal(validateOfferInput({}, { available: 6 }).ok, false);
  });

  test("rejects offering more units than the bank holds", () => {
    const result = validateOfferInput({ units: "5" }, { available: 2 });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.deepEqual(
      result.errors.map((error) => error.code),
      ["bank.offer.error.tooMany"],
    );
  });

  test("reserving needs a batch and cannot exceed the offer", () => {
    const noBatch = validateOfferInput(
      { units: "3", reserveUnits: "2" },
      { available: 6 },
    );
    assert.equal(noBatch.ok, false);
    if (!noBatch.ok) {
      assert.deepEqual(noBatch.errors.map((error) => error.code), ["bank.offer.error.batch"]);
    }

    const tooMuch = validateOfferInput(
      { units: "2", reserveUnits: "3", batchId: "batch-1" },
      { available: 6, batchAvailable: 6 },
    );
    assert.equal(tooMuch.ok, false);
    if (!tooMuch.ok) {
      assert.deepEqual(tooMuch.errors.map((error) => error.code), ["bank.offer.error.reserve"]);
    }
  });

  test("reserving more than the batch has free is rejected", () => {
    const result = validateOfferInput(
      { units: "3", reserveUnits: "3", batchId: "batch-1" },
      { available: 6, batchAvailable: 1 },
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.deepEqual(
      result.errors.map((error) => error.code),
      ["bank.offer.error.batchAvailable"],
    );
  });
});
