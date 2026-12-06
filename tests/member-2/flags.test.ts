/**
 * Unit tests for src/lib/admin/flags.ts — Module 16.3 / A-05 (Member 2, Sprint 2).
 *
 * Run: node tests/member-2/flags.test.ts
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  FLAG_ACTIONS,
  FLAG_ENTITY_TYPES,
  flagEntityLabelKey,
} from "../../src/lib/admin/flags.ts";
import { humanizeAuditAction } from "../../src/lib/admin/audit.ts";
import {
  isFlagAction,
  isFlagEntityType,
  isOpenFlag,
  validateFlagInput,
  validateFlagResolution,
} from "../../src/lib/admin/flags.ts";

function flagCodes(result: ReturnType<typeof validateFlagInput>, field: string): string[] {
  return result.errors.filter((error) => error.field === field).map((error) => error.message);
}

describe("validateFlagInput", () => {
  test("accepts a campaign report with a reason", () => {
    const result = validateFlagInput({
      entityType: "campaign",
      entityId: "00000000-0000-0000-0000-000000000001",
      reason: "The venue details look wrong.",
    });
    assert.equal(result.ok, true);
    assert.equal(result.values.reason, "The venue details look wrong.");
  });

  test("rejects an unknown entity type", () => {
    const result = validateFlagInput({ entityType: "donor", entityId: "x", reason: "wrong" });
    assert.equal(result.ok, false);
    assert.deepEqual(flagCodes(result, "entityType"), ["invalid"]);
  });

  test("requires an entity id and a reason of 3–500 characters", () => {
    const missing = validateFlagInput({ entityType: "campaign", entityId: "", reason: "x" });
    assert.deepEqual(flagCodes(missing, "entityId"), ["required"]);
    assert.deepEqual(flagCodes(missing, "reason"), ["invalid"]);

    const tooLong = validateFlagInput({
      entityType: "campaign",
      entityId: "abc",
      reason: "x".repeat(501),
    });
    assert.deepEqual(flagCodes(tooLong, "reason"), ["invalid"]);
  });

  test("trims the reason before storing it", () => {
    const result = validateFlagInput({
      entityType: "organization",
      entityId: "abc",
      reason: "   bad behaviour   ",
    });
    assert.equal(result.values.reason, "bad behaviour");
  });
});

describe("validateFlagResolution", () => {
  test("hiding requires a reason; dismissing does not", () => {
    const hide = validateFlagResolution({ flagId: "f1", action: "hide", reason: "  " });
    assert.equal(hide.ok, false);
    assert.deepEqual(hide.errors.filter((error) => error.field === "reason").map((error) => error.message), ["required"]);

    const dismiss = validateFlagResolution({ flagId: "f1", action: "dismiss", reason: "" });
    assert.equal(dismiss.ok, true);
  });

  test("accepts hide with a three-character reason", () => {
    const result = validateFlagResolution({ flagId: "f1", action: "hide", reason: "bad" });
    assert.equal(result.ok, true);
  });

  test("rejects an unknown action and a missing flag id", () => {
    const result = validateFlagResolution({ flagId: "", action: "delete", reason: "bad" });
    assert.deepEqual(result.errors.filter((e) => e.field === "flagId").map((e) => e.message), ["required"]);
    assert.deepEqual(result.errors.filter((e) => e.field === "action").map((e) => e.message), ["invalid"]);
  });
});

describe("flag helpers", () => {
  test("entity types and actions are the documented controlled values", () => {
    assert.deepEqual([...FLAG_ENTITY_TYPES], ["request", "campaign", "organization"]);
    assert.deepEqual([...FLAG_ACTIONS], ["hide", "dismiss"]);
    assert.equal(isFlagEntityType("campaign"), true);
    assert.equal(isFlagEntityType("donor"), false);
    assert.equal(isFlagAction("hide"), true);
    assert.equal(isFlagAction("delete"), false);
  });

  test("only an open flag can be reviewed", () => {
    assert.equal(isOpenFlag("open"), true);
    assert.equal(isOpenFlag("hidden"), false);
    assert.equal(isOpenFlag("dismissed"), false);
  });

  test("each entity type maps to its dictionary key", () => {
    assert.equal(flagEntityLabelKey("request"), "admin.flags.entityRequest");
    assert.equal(flagEntityLabelKey("campaign"), "admin.flags.entityCampaign");
    assert.equal(flagEntityLabelKey("organization"), "admin.flags.entityOrganization");
  });

  test("action humanising is available for unknown audit actions", () => {
    assert.equal(humanizeAuditAction("campaign_approved"), "campaign approved");
    assert.equal(humanizeAuditAction("flag_created"), "flag created");
  });
});
