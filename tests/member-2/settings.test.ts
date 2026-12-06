/**
 * Unit tests for src/lib/admin/settings.ts — Module 16.5 / A-08 (Member 2, Sprint 2).
 *
 * Run: node tests/member-2/settings.test.ts
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  DEFAULT_COMPATIBILITY,
  DEFAULT_MATCHING,
  DEFAULT_MONITORING,
  validateAdminSettings,
  type AdminSettings,
} from "../../src/lib/admin/settings.ts";

const VALID: AdminSettings = {
  matching: { ...DEFAULT_MATCHING },
  monitoring: { ...DEFAULT_MONITORING, expiry_warning_days: { ...DEFAULT_MONITORING.expiry_warning_days } },
  areas: [{ name_en: "Saddar", name_ur: "صدر", lat: 24.8607, lng: 67.0011 }],
  compatibility: {
    donor_to_recipient: { ...DEFAULT_COMPATIBILITY.donor_to_recipient },
    same_group_components: [...DEFAULT_COMPATIBILITY.same_group_components],
  },
};

function errorsFor(input: unknown, field: string): string[] {
  const result = validateAdminSettings(input);
  assert.equal(result.ok, false);
  if (result.ok) return [];
  return result.errors.filter((error) => error.field === field).map((error) => error.message);
}

describe("validateAdminSettings", () => {
  test("accepts the default configuration", () => {
    const result = validateAdminSettings(VALID);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.areas.length, 1);
      assert.equal(result.value.compatibility.donor_to_recipient["O-"].length, 8);
    }
  });

  test("rejects an out-of-range distance", () => {
    const input = {
      ...VALID,
      matching: { ...DEFAULT_MATCHING, critical_distance_km: 0 },
    };
    assert.deepEqual(errorsFor(input, "matching.critical_distance_km"), ["invalid"]);
  });

  test("rejects weights that do not add up to 100%", () => {
    const input = {
      ...VALID,
      matching: { ...DEFAULT_MATCHING, proximity_weight: 0.9, recency_weight: 0.4 },
    };
    assert.deepEqual(errorsFor(input, "matching.weights"), ["sum"]);
  });

  test("rejects an empty area list, duplicate English names and bad coordinates", () => {
    const input = {
      ...VALID,
      areas: [
        { name_en: "Saddar", name_ur: "صدر", lat: 24.86, lng: 67.0 },
        { name_en: "Saddar", name_ur: "صدر", lat: 200, lng: 67.0 },
      ],
    };
    const result = validateAdminSettings(input);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.some((error) => error.field === "areas.1.name_en" && error.message === "duplicate"));
      assert.ok(result.errors.some((error) => error.field === "areas.1.lat" && error.message === "invalid"));
    }

    assert.deepEqual(errorsFor({ ...VALID, areas: [] }, "areas"), ["length"]);
  });

  test("rejects a compatibility matrix with a missing donor group", () => {
    const input = {
      ...VALID,
      compatibility: {
        donor_to_recipient: {
          ...DEFAULT_COMPATIBILITY.donor_to_recipient,
          "O-": [],
        },
        same_group_components: [...DEFAULT_COMPATIBILITY.same_group_components],
      },
    };
    assert.deepEqual(errorsFor(input, "compatibility.O-"), ["required"]);
  });

  test("rejects unknown blood groups in a compatibility row", () => {
    const input = {
      ...VALID,
      compatibility: {
        donor_to_recipient: {
          ...DEFAULT_COMPATIBILITY.donor_to_recipient,
          "A+": ["A+", "Z+"],
        },
        same_group_components: [...DEFAULT_COMPATIBILITY.same_group_components],
      },
    };
    assert.deepEqual(errorsFor(input, "compatibility.A+"), ["invalid"]);
  });

  test("rejects an expiry warning window outside 0–365 days", () => {
    const input = {
      ...VALID,
      monitoring: {
        ...DEFAULT_MONITORING,
        expiry_warning_days: { ...DEFAULT_MONITORING.expiry_warning_days, Platelets: 400 },
      },
    };
    assert.deepEqual(errorsFor(input, "monitoring.expiry_warning_days.Platelets"), ["invalid"]);
  });
});
