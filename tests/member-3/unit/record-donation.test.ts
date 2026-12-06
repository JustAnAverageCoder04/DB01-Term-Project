/**
 * Unit tests for B-07 - blood bank records a donation (FR-DON-04).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBankDonationInput } from "../../../src/lib/donations/rules.ts";

const now = new Date("2026-12-06T10:00:00.000Z"); // 15:00 Karachi

function input(over: Record<string, unknown> = {}) {
  return { donorPhone: "0300 1234567", donatedOn: "2026-12-05", ...over };
}

test("accepts a valid donation and normalises the phone", () => {
  const result = validateBankDonationInput(input(), now);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.values.donorPhone, "+923001234567");
    assert.equal(result.values.donatedOn, "2026-12-05");
  }
});

test("accepts today's Karachi date", () => {
  const result = validateBankDonationInput(input({ donatedOn: "2026-12-06" }), now);
  assert.equal(result.ok, true);
});

test("refuses a future donation date", () => {
  const result = validateBankDonationInput(input({ donatedOn: "2026-12-07" }), now);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(result.errors.map((e) => e.message), ["bank.record.error.dateFuture"]);
  }
});

test("refuses a missing or invalid phone", () => {
  for (const donorPhone of ["", "12345", "021-1234567", "not-a-phone"]) {
    const result = validateBankDonationInput(input({ donorPhone }), now);
    assert.equal(result.ok, false, donorPhone);
  }
});

test("refuses a missing or impossible date", () => {
  for (const donatedOn of ["", "2026-02-30", "30-11-2026"]) {
    const result = validateBankDonationInput(input({ donatedOn }), now);
    assert.equal(result.ok, false, donatedOn);
  }
});

test("reports both phone and date problems together", () => {
  const result = validateBankDonationInput({ donorPhone: "123", donatedOn: "" }, now);
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.errors.length, 2);
    assert.deepEqual(
      result.errors.map((e) => e.field).sort(),
      ["donatedOn", "donorPhone"],
    );
  }
});
