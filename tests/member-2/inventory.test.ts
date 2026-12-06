/**
 * Unit tests for src/lib/admin/inventory.ts — Module 15 / A-01 (Member 2, Sprint 2).
 *
 * Run: node tests/member-2/inventory.test.ts
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  aggregateInventory,
  isLowStock,
  summarizeBanks,
  type InventoryRow,
} from "../../src/lib/admin/inventory.ts";

const NOW = new Date("2026-12-02T12:00:00Z");
const DAY = 86_400_000;

function row(overrides: Partial<InventoryRow> = {}): InventoryRow {
  return {
    bankId: "bank-1",
    bankName: "Karachi Blood Bank",
    bloodGroup: "O-",
    component: "Red blood cells",
    available: 10,
    expiresAt: new Date(NOW.getTime() + 20 * DAY).toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

const OPTIONS = {
  warningDays: { Platelets: 2, "Whole blood": 7, "Red blood cells": 7, Plasma: 30 },
  lowStockThreshold: 5,
  now: NOW,
};

describe("aggregateInventory", () => {
  test("sums the same group + component across banks and records both banks", () => {
    const totals = aggregateInventory(
      [
        row({ available: 10 }),
        row({ bankId: "bank-2", bankName: "Clifton Community Blood Bank", available: 15 }),
        row({ component: "Plasma", available: 7, expiresAt: new Date(NOW.getTime() + 20 * DAY).toISOString() }),
      ],
      OPTIONS,
    );

    assert.equal(totals.length, 2);
    const redCells = totals.find((entry) => entry.component === "Red blood cells");
    assert.equal(redCells?.available, 25);
    assert.equal(redCells?.banks.length, 2);
  });

  test("counts only units inside the component's warning window as expiring", () => {
    const totals = aggregateInventory(
      [
        row({ available: 6, component: "Platelets", expiresAt: new Date(NOW.getTime() + 1 * DAY).toISOString() }),
        row({ available: 4, component: "Platelets", expiresAt: new Date(NOW.getTime() + 10 * DAY).toISOString() }),
        row({ available: 9, component: "Plasma", expiresAt: new Date(NOW.getTime() + 10 * DAY).toISOString() }),
      ],
      OPTIONS,
    );

    const platelets = totals.find((entry) => entry.component === "Platelets");
    assert.equal(platelets?.available, 10);
    assert.equal(platelets?.expiring, 6);

    const plasma = totals.find((entry) => entry.component === "Plasma");
    assert.equal(plasma?.expiring, 9); // 30-day plasma window includes 10 days
  });

  test("marks a row as low stock at or below the configured threshold", () => {
    const totals = aggregateInventory([row({ available: 5 })], OPTIONS);
    assert.equal(totals[0].lowStock, true);

    const above = aggregateInventory([row({ available: 6 })], OPTIONS);
    assert.equal(above[0].lowStock, false);
  });

  test("ignores zero/negative availability and returns an empty list for no rows", () => {
    assert.deepEqual(aggregateInventory([], OPTIONS), []);
    assert.deepEqual(
      aggregateInventory([row({ available: 0 }), row({ available: -3 })], OPTIONS),
      [],
    );
  });

  test("sorts by the SRS blood-group order and then the component order", () => {
    const totals = aggregateInventory(
      [
        row({ bloodGroup: "O+", component: "Plasma" }),
        row({ bloodGroup: "A+", component: "Whole blood" }),
        row({ bloodGroup: "A+", component: "Platelets", expiresAt: new Date(NOW.getTime() + 30 * DAY).toISOString() }),
      ],
      OPTIONS,
    );

    assert.deepEqual(
      totals.map((entry) => `${entry.bloodGroup}/${entry.component}`),
      ["A+/Whole blood", "A+/Platelets", "O+/Plasma"],
    );
  });
});

describe("summarizeBanks", () => {
  test("one summary per bank, sorted by available quantity", () => {
    const summaries = summarizeBanks(
      [
        row({ bankId: "bank-1", bankName: "Karachi Blood Bank", available: 10 }),
        row({ bankId: "bank-2", bankName: "Clifton Community Blood Bank", available: 20 }),
      ],
      OPTIONS,
    );

    assert.equal(summaries.length, 2);
    assert.equal(summaries[0].name, "Clifton Community Blood Bank");
    assert.equal(summaries[0].available, 20);
    assert.equal(summaries[1].available, 10);
  });
});

describe("isLowStock", () => {
  test("is inclusive at the threshold and rejects non-finite input", () => {
    assert.equal(isLowStock(5, 5), true);
    assert.equal(isLowStock(4, 5), true);
    assert.equal(isLowStock(6, 5), false);
    assert.equal(isLowStock(Number.NaN, 5), false);
  });
});
