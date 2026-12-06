/**
 * Unit tests for src/lib/admin/reports.ts — Module 16.1/16.2 / A-07 (Member 2, Sprint 2).
 *
 * Run: node tests/member-2/reports.test.ts
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  isReportTab,
  pktToday,
  resolveReportRange,
} from "../../src/lib/admin/reports.ts";

const NOON_UTC = new Date("2026-12-02T12:00:00Z");

describe("pktToday", () => {
  test("uses the Karachi calendar day, not the UTC day", () => {
    assert.equal(pktToday(new Date("2026-12-02T20:00:00Z")), "2026-12-03");
    assert.equal(pktToday(new Date("2026-12-02T18:59:00Z")), "2026-12-02");
  });
});

describe("resolveReportRange", () => {
  test("defaults to the last 30 PKT days", () => {
    const range = resolveReportRange(undefined, undefined, NOON_UTC);
    assert.ok(range);
    assert.equal(range?.to, "2026-12-02");
    assert.equal(range?.from, "2026-11-03");
  });

  test("accepts an explicit range and converts the PKT boundaries to UTC", () => {
    const range = resolveReportRange("2026-11-01", "2026-11-30", NOON_UTC);
    assert.ok(range);
    assert.equal(range?.fromIso, "2026-10-31T19:00:00.000Z");
    assert.equal(range?.toExclusiveIso, "2026-11-30T19:00:00.000Z");
  });

  test("returns null for a reversed range", () => {
    assert.equal(resolveReportRange("2026-12-02", "2026-12-01", NOON_UTC), null);
  });

  test("falls back to the default window for an invalid `from`", () => {
    const range = resolveReportRange("not-a-date", "2026-12-01", NOON_UTC);
    assert.equal(range?.to, "2026-12-01");
    assert.equal(range?.from, "2026-11-02");
  });

  test("falls back to today when only an invalid `to` is supplied", () => {
    const range = resolveReportRange("2026-11-01", "2026-02-31", NOON_UTC);
    assert.equal(range?.to, "2026-12-02");
  });
});

describe("isReportTab", () => {
  test("accepts only the three A-07 tabs", () => {
    assert.equal(isReportTab("requests"), true);
    assert.equal(isReportTab("donations"), true);
    assert.equal(isReportTab("inventory"), true);
    assert.equal(isReportTab("settings"), false);
    assert.equal(isReportTab(undefined), false);
  });
});
