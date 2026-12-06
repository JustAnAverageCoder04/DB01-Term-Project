/**
 * Unit tests for src/lib/admin/audit.ts — Module 16.4 / A-06 (Member 2, Sprint 2).
 *
 * Run: node tests/member-2/audit.test.ts
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  AUDIT_PAGE_SIZE,
  auditActionKey,
  auditPageHref,
  humanizeAuditAction,
  normalizeAuditFilter,
} from "../../src/lib/admin/audit.ts";

describe("normalizeAuditFilter", () => {
  test("defaults to page 1, page size 50 and empty filters", () => {
    const filter = normalizeAuditFilter(undefined);
    assert.equal(filter.page, 1);
    assert.equal(filter.pageSize, AUDIT_PAGE_SIZE);
    assert.deepEqual(
      { q: filter.q, action: filter.action, role: filter.role, from: filter.from, to: filter.to },
      { q: "", action: "", role: "", from: "", to: "" },
    );
  });

  test("trims values and accepts the first entry of an array", () => {
    const filter = normalizeAuditFilter({
      q: "  organization  ",
      action: ["organization_approved", "ignored"],
      role: "admin",
      from: "2026-11-01",
      to: "2026-11-30",
      page: "3",
    });
    assert.equal(filter.q, "organization");
    assert.equal(filter.action, "organization_approved");
    assert.equal(filter.role, "admin");
    assert.equal(filter.from, "2026-11-01");
    assert.equal(filter.to, "2026-11-30");
    assert.equal(filter.page, 3);
  });

  test("clamps invalid or negative pages to 1", () => {
    assert.equal(normalizeAuditFilter({ page: "0" }).page, 1);
    assert.equal(normalizeAuditFilter({ page: "-2" }).page, 1);
    assert.equal(normalizeAuditFilter({ page: "abc" }).page, 1);
  });
});

describe("auditPageHref", () => {
  const filter = normalizeAuditFilter({
    q: "Sana",
    action: "login_success",
    role: "admin",
    from: "2026-11-01",
    to: "2026-11-30",
    page: "2",
  });

  test("preserves filters and adds the requested page", () => {
    const href = auditPageHref(filter, 3);
    assert.ok(href.startsWith("/admin/audit?"));
    assert.ok(href.includes("q=Sana"));
    assert.ok(href.includes("action=login_success"));
    assert.ok(href.includes("page=3"));
  });

  test("omits page 1 from the query", () => {
    assert.equal(auditPageHref(filter, 1).includes("page="), false);
  });
});

describe("audit action labels", () => {
  test("uses a dictionary key and a readable fallback", () => {
    assert.equal(auditActionKey("settings_updated"), "admin.audit.action.settings_updated");
    assert.equal(humanizeAuditAction("content_hidden"), "content hidden");
  });
});
