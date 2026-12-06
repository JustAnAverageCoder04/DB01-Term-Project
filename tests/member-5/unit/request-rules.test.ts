/**
 * Member 5 - Module 10 unit tests: request validation, delivery date, edit rules, statuses and
 * transitions, partial units, cancel reason, expiry, filters, donor-contact privacy, request numbers.
 * Pure functions only (no database, no Next.js).
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  canCancel,
  canEdit,
  canTransition,
  changedFields,
  checkDeliveryDate,
  formatRequestNumber,
  isActiveStatus,
  isCalendarDate,
  isDueForExpiry,
  isFinalStatus,
  isUuid,
  isVisibleToBanks,
  normalizeFilter,
  pktDate,
  pktTime,
  pktToInstant,
  REQUEST_STATUSES,
  splitRequests,
  toDateTimeLocal,
  totalOffered,
  validateCancelReason,
  validateEditInput,
  validatePartialUnits,
  validateRequestInput,
  visibleDonorContact,
  type ListedRequest,
  type RequestFieldError,
  type RequestStatus,
  type StoredRequestFields,
} from "../../../src/lib/requests/rules";

// 4 Dec 2026, 14:00 in Karachi
const NOW = new Date("2026-12-04T09:00:00Z");

function good(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    bloodGroup: "O-",
    component: "Red blood cells",
    units: 4,
    urgency: "Critical",
    neededBy: "2026-12-10T10:00",
    deliveryDate: "2026-12-08",
    contactPerson: "Dr Ayesha Khan",
    contactPhone: "+923001234567",
    collectionBankId: "",
    ...over,
  };
}

function codes(input: Record<string, unknown>): string[] {
  const result = validateRequestInput(input, NOW);
  return result.ok ? [] : result.errors.map((e) => `${e.field}:${e.code}`);
}

describe("Karachi time helpers", () => {
  test("pktDate and pktTime shift UTC by five hours", () => {
    assert.equal(pktDate(NOW), "2026-12-04");
    assert.equal(pktTime(NOW), "14:00");
    assert.equal(pktDate("2026-12-04T20:00:00Z"), "2026-12-05");
  });

  test("pktToInstant converts what was typed in Karachi to a real instant", () => {
    assert.equal(pktToInstant("2026-12-10T10:00")?.toISOString(), "2026-12-10T05:00:00.000Z");
    assert.equal(pktToInstant("2026-12-10 10:00")?.toISOString(), "2026-12-10T05:00:00.000Z");
  });

  test("pktToInstant rejects impossible dates and bad shapes", () => {
    assert.equal(pktToInstant("2026-02-31T10:00"), null);
    assert.equal(pktToInstant("2026-13-01T10:00"), null);
    assert.equal(pktToInstant("2026-12-10T25:00"), null);
    assert.equal(pktToInstant("tomorrow"), null);
    assert.equal(pktToInstant(""), null);
  });

  test("toDateTimeLocal round-trips with pktToInstant", () => {
    const instant = pktToInstant("2026-12-10T10:00") as Date;
    assert.equal(toDateTimeLocal(instant), "2026-12-10T10:00");
  });

  test("isCalendarDate", () => {
    assert.equal(isCalendarDate("2026-12-08"), true);
    assert.equal(isCalendarDate("2026-02-29"), false);
    assert.equal(isCalendarDate("2028-02-29"), true);
    assert.equal(isCalendarDate("08-12-2026"), false);
  });
});

describe("request numbers", () => {
  test("REQ-YYYY-NNNN with four digits", () => {
    assert.equal(formatRequestNumber(2026, 1), "REQ-2026-0001");
    assert.equal(formatRequestNumber(2026, 42), "REQ-2026-0042");
    assert.equal(formatRequestNumber(2027, 12345), "REQ-2027-12345");
  });
});

describe("validateRequestInput (H-03)", () => {
  test("a complete form is accepted and normalised", () => {
    const result = validateRequestInput(good(), NOW);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.values.bloodGroup, "O-");
    assert.equal(result.values.units, 4);
    assert.equal(result.values.neededBy.toISOString(), "2026-12-10T05:00:00.000Z");
    assert.equal(result.values.deliveryDate, "2026-12-08");
    assert.equal(result.values.contactPhone, "+923001234567");
    assert.equal(result.values.collectionBankId, null);
  });

  test("a local mobile number is normalised to +92", () => {
    const result = validateRequestInput(good({ contactPhone: "0300 1234567" }), NOW);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.values.contactPhone, "+923001234567");
  });

  test("every field is required", () => {
    const result = validateRequestInput({}, NOW);
    assert.equal(result.ok, false);
    if (result.ok) return;
    const fields = result.errors.map((e) => e.field).sort();
    assert.deepEqual(fields, [
      "bloodGroup",
      "component",
      "contactPerson",
      "contactPhone",
      "deliveryDate",
      "neededBy",
      "units",
      "urgency",
    ]);
    assert.ok(result.errors.every((e) => e.code === "required"));
  });

  test("blood group and component must be from the lists", () => {
    assert.deepEqual(codes(good({ bloodGroup: "C+" })), ["bloodGroup:invalid"]);
    assert.deepEqual(codes(good({ component: "Bone marrow" })), ["component:invalid"]);
  });

  test("all eight blood groups and four components are accepted", () => {
    for (const g of ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]) {
      assert.deepEqual(codes(good({ bloodGroup: g })), [], g);
    }
    for (const c of ["Whole blood", "Red blood cells", "Platelets", "Plasma"]) {
      assert.deepEqual(codes(good({ component: c })), [], c);
    }
  });

  test("units: whole number from 1 to 100", () => {
    assert.deepEqual(codes(good({ units: 0 })), ["units:invalid"]);
    assert.deepEqual(codes(good({ units: -3 })), ["units:invalid"]);
    assert.deepEqual(codes(good({ units: 101 })), ["units:invalid"]);
    assert.deepEqual(codes(good({ units: 2.5 })), ["units:invalid"]);
    assert.deepEqual(codes(good({ units: "abc" })), ["units:invalid"]);
    assert.deepEqual(codes(good({ units: "" })), ["units:required"]);
    assert.deepEqual(codes(good({ units: 1 })), []);
    assert.deepEqual(codes(good({ units: 100 })), []);
    assert.deepEqual(codes(good({ units: "7" })), []);
  });

  test("urgency must be Critical, Urgent or Planned", () => {
    assert.deepEqual(codes(good({ urgency: "ASAP" })), ["urgency:invalid"]);
    assert.deepEqual(codes(good({ urgency: "critical" })), ["urgency:invalid"]);
    for (const u of ["Critical", "Urgent", "Planned"]) assert.deepEqual(codes(good({ urgency: u })), []);
  });

  test("needed-by must be a real date and time later than now", () => {
    assert.deepEqual(codes(good({ neededBy: "2026-12-04T13:59", deliveryDate: "2026-12-04" })), ["neededBy:past"]);
    assert.deepEqual(codes(good({ neededBy: "2026-12-04T14:00", deliveryDate: "2026-12-04" })), ["neededBy:past"]);
    assert.deepEqual(codes(good({ neededBy: "2026-12-04T14:01", deliveryDate: "2026-12-04" })), []);
    assert.deepEqual(codes(good({ neededBy: "2026-02-31T10:00" })).includes("neededBy:invalid"), true);
    assert.deepEqual(codes(good({ neededBy: "next week" })).includes("neededBy:invalid"), true);
  });

  test("contact person: 2 to 100 characters", () => {
    assert.deepEqual(codes(good({ contactPerson: "A" })), ["contactPerson:tooShort"]);
    assert.deepEqual(codes(good({ contactPerson: "A".repeat(101) })), ["contactPerson:tooLong"]);
    assert.deepEqual(codes(good({ contactPerson: "  " })), ["contactPerson:required"]);
    assert.deepEqual(codes(good({ contactPerson: "Al" })), []);
  });

  test("contact phone must be a Pakistani mobile number", () => {
    assert.deepEqual(codes(good({ contactPhone: "12345" })), ["contactPhone:invalid"]);
    assert.deepEqual(codes(good({ contactPhone: "+14155550100" })), ["contactPhone:invalid"]);
    assert.deepEqual(codes(good({ contactPhone: "" })), ["contactPhone:required"]);
  });

  test("collection bank must be a UUID when given", () => {
    assert.deepEqual(codes(good({ collectionBankId: "not-a-uuid" })), ["collectionBankId:invalid"]);
    const id = "3f2b8f58-6b54-4a0a-9c8e-0f6a1d2b3c4d";
    const result = validateRequestInput(good({ collectionBankId: id }), NOW);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.values.collectionBankId, id);
  });

  test("several mistakes are all reported at once", () => {
    const found = codes(good({ units: 0, urgency: "", contactPerson: "" }));
    assert.deepEqual(found.sort(), ["contactPerson:required", "units:invalid", "urgency:required"]);
  });

  test("a patient name field is never read", () => {
    const result = validateRequestInput(good({ patientName: "Someone" }), NOW);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(JSON.stringify(result.values).includes("Someone"), false);
  });
});

describe("delivery date (FR-REQ-10)", () => {
  test("required", () => {
    assert.deepEqual(codes(good({ deliveryDate: "" })), ["deliveryDate:required"]);
    assert.deepEqual(codes(good({ deliveryDate: undefined })), ["deliveryDate:required"]);
  });

  test("today in Karachi is allowed", () => {
    assert.deepEqual(codes(good({ neededBy: "2026-12-04T18:00", deliveryDate: "2026-12-04" })), []);
  });

  test("yesterday is refused", () => {
    assert.deepEqual(codes(good({ deliveryDate: "2026-12-03" })), ["deliveryDate:past"]);
  });

  test("later than the needed-by date is refused", () => {
    assert.deepEqual(codes(good({ deliveryDate: "2026-12-11" })), ["deliveryDate:afterNeededBy"]);
  });

  test("the same day as the needed-by date is allowed", () => {
    assert.deepEqual(codes(good({ deliveryDate: "2026-12-10" })), []);
  });

  test("a date that is not a calendar date is refused", () => {
    assert.deepEqual(codes(good({ deliveryDate: "2026-02-30" })), ["deliveryDate:invalid"]);
    assert.deepEqual(codes(good({ deliveryDate: "10/12/2026" })), ["deliveryDate:invalid"]);
  });

  test("Karachi date, not UTC date, decides what 'today' is", () => {
    // 2026-12-04T20:00Z is already 5 Dec in Karachi, so 4 Dec is the past.
    const late = new Date("2026-12-04T20:00:00Z");
    const errors: RequestFieldError[] = [];
    assert.equal(checkDeliveryDate("2026-12-04", null, late, errors), null);
    assert.deepEqual(errors, [{ field: "deliveryDate", code: "past" }]);
    const ok: RequestFieldError[] = [];
    assert.equal(checkDeliveryDate("2026-12-05", null, late, ok), "2026-12-05");
    assert.deepEqual(ok, []);
  });

  test("without a needed-by date only the past check applies", () => {
    const errors: RequestFieldError[] = [];
    assert.equal(checkDeliveryDate("2030-01-01", null, NOW, errors), "2030-01-01");
  });
});

describe("statuses and transitions (A-14)", () => {
  const all = [...REQUEST_STATUSES] as RequestStatus[];

  test("the five statuses", () => {
    assert.deepEqual([...REQUEST_STATUSES], ["open", "partially_fulfilled", "fulfilled", "cancelled", "expired"]);
  });

  test("active and final statuses are complementary", () => {
    for (const s of all) assert.equal(isActiveStatus(s), !isFinalStatus(s), s);
    assert.equal(isActiveStatus("open"), true);
    assert.equal(isActiveStatus("partially_fulfilled"), true);
    assert.equal(isFinalStatus("fulfilled"), true);
    assert.equal(isFinalStatus("cancelled"), true);
    assert.equal(isFinalStatus("expired"), true);
  });

  test("edit, cancel and bank visibility only while active", () => {
    for (const s of all) {
      assert.equal(canEdit(s), isActiveStatus(s), s);
      assert.equal(canCancel(s), isActiveStatus(s), s);
      assert.equal(isVisibleToBanks(s), isActiveStatus(s), s);
    }
  });

  test("a final status never changes", () => {
    for (const from of ["fulfilled", "cancelled", "expired"] as RequestStatus[]) {
      for (const to of all) assert.equal(canTransition(from, to), false, `${from}->${to}`);
    }
  });

  test("open moves to every other status but not to itself", () => {
    assert.equal(canTransition("open", "open"), false);
    for (const to of ["partially_fulfilled", "fulfilled", "cancelled", "expired"] as RequestStatus[]) {
      assert.equal(canTransition("open", to), true, to);
    }
  });

  test("partially fulfilled can receive more units or close", () => {
    for (const to of all) assert.equal(canTransition("partially_fulfilled", to), true, to);
  });
});

describe("validateEditInput (H-06)", () => {
  const current: StoredRequestFields = {
    status: "open",
    units: 4,
    unitsReceived: 0,
    urgency: "Critical",
    neededBy: pktToInstant("2026-12-10T10:00") as Date,
    deliveryDate: "2026-12-08",
  };
  const edit = (over: Record<string, unknown> = {}) => ({
    units: 4,
    urgency: "Critical",
    neededBy: "2026-12-10T10:00",
    deliveryDate: "2026-12-08",
    reason: "",
    ...over,
  });
  const run = (input: Record<string, unknown>, cur: StoredRequestFields = current) => {
    const r = validateEditInput(input, cur, NOW);
    return r.ok ? [] : r.errors.map((e) => `${e.field}:${e.code}`);
  };

  test("an unchanged form is valid", () => {
    assert.deepEqual(run(edit()), []);
  });

  test("a quantity-only edit works even when the stored dates are now in the past", () => {
    const later = new Date("2026-12-09T09:00:00Z");
    const r = validateEditInput(edit({ units: 6 }), current, later);
    // needed-by (10 Dec 10:00) is still in the future at that moment, delivery 8 Dec is unchanged
    assert.equal(r.ok, true);
  });

  test("an unchanged delivery date in the past is not re-checked against today", () => {
    const stored = { ...current, deliveryDate: "2026-12-03" };
    assert.deepEqual(run(edit({ deliveryDate: "2026-12-03", units: 5 }), stored), []);
  });

  test("a new delivery date follows the creation rules", () => {
    assert.deepEqual(run(edit({ deliveryDate: "2026-12-03" })), ["deliveryDate:past"]);
    assert.deepEqual(run(edit({ deliveryDate: "2026-12-11" })), ["deliveryDate:afterNeededBy"]);
    assert.deepEqual(run(edit({ deliveryDate: "2026-12-10" })), []);
  });

  test("moving needed-by earlier than the unchanged delivery date is refused", () => {
    assert.deepEqual(run(edit({ neededBy: "2026-12-07T10:00" })), ["deliveryDate:afterNeededBy"]);
  });

  test("a new needed-by must be in the future", () => {
    assert.deepEqual(run(edit({ neededBy: "2026-12-04T10:00", deliveryDate: "2026-12-04" })), ["neededBy:past"]);
  });

  test("quantity cannot drop to or below the units already received", () => {
    const partial: StoredRequestFields = { ...current, status: "partially_fulfilled", unitsReceived: 2 };
    assert.deepEqual(run(edit({ units: 2 }), partial), ["units:belowReceived"]);
    assert.deepEqual(run(edit({ units: 1 }), partial), ["units:belowReceived"]);
    assert.deepEqual(run(edit({ units: 3 }), partial), []);
  });

  test("urgency, units and reason are validated", () => {
    assert.deepEqual(run(edit({ units: 0 })), ["units:invalid"]);
    assert.deepEqual(run(edit({ urgency: "Soon" })), ["urgency:invalid"]);
    assert.deepEqual(run(edit({ reason: "x".repeat(301) })), ["reason:tooLong"]);
  });

  test("an optional reason is trimmed and kept; blank becomes null", () => {
    const a = validateEditInput(edit({ reason: "  More patients  " }), current, NOW);
    const b = validateEditInput(edit({ reason: "   " }), current, NOW);
    assert.equal(a.ok && a.values.reason, "More patients");
    assert.equal(b.ok && b.values.reason, null);
  });

  test("closed requests cannot be edited", () => {
    for (const status of ["fulfilled", "cancelled", "expired"] as RequestStatus[]) {
      assert.deepEqual(run(edit(), { ...current, status }), ["status:notAllowed"], status);
    }
  });

  test("changedFields lists only what changed", () => {
    const r = validateEditInput(edit({ units: 6, urgency: "Urgent" }), current, NOW);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    const changes = changedFields(current, r.values);
    assert.deepEqual(
      changes.map((c) => c.field),
      ["units", "urgency"],
    );
    assert.deepEqual(changes[0], { field: "units", from: 4, to: 6 });
    const same = validateEditInput(edit(), current, NOW);
    assert.equal(same.ok, true);
    if (same.ok) assert.deepEqual(changedFields(current, same.values), []);
  });

  test("changedFields sees date changes", () => {
    const r = validateEditInput(edit({ neededBy: "2026-12-12T10:00", deliveryDate: "2026-12-09" }), current, NOW);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.deepEqual(
      changedFields(current, r.values).map((c) => c.field),
      ["neededBy", "deliveryDate"],
    );
  });
});

describe("validatePartialUnits (H-05)", () => {
  const cur = { status: "open" as RequestStatus, units: 5, unitsReceived: 0 };
  const run = (value: unknown, c = cur) => {
    const r = validatePartialUnits(value, c);
    return r.ok ? r.unitsReceived : r.errors.map((e) => `${e.field}:${e.code}`).join(",");
  };

  test("accepts 1 up to units minus one", () => {
    assert.equal(run(1), 1);
    assert.equal(run("4"), 4);
  });

  test("refuses zero, all units, more than requested and non-numbers", () => {
    assert.equal(run(0), "unitsReceived:invalid");
    assert.equal(run(5), "unitsReceived:invalid");
    assert.equal(run(9), "unitsReceived:invalid");
    assert.equal(run(2.5), "unitsReceived:invalid");
    assert.equal(run("many"), "unitsReceived:invalid");
  });

  test("required", () => {
    assert.equal(run(""), "unitsReceived:required");
    assert.equal(run(undefined), "unitsReceived:required");
    assert.equal(run(null), "unitsReceived:required");
  });

  test("must exceed what was already received", () => {
    const partial = { status: "partially_fulfilled" as RequestStatus, units: 5, unitsReceived: 2 };
    assert.equal(run(2, partial), "unitsReceived:belowReceived");
    assert.equal(run(1, partial), "unitsReceived:belowReceived");
    assert.equal(run(3, partial), 3);
  });

  test("closed requests are refused", () => {
    for (const status of ["fulfilled", "cancelled", "expired"] as RequestStatus[]) {
      assert.equal(run(2, { ...cur, status }), "status:notAllowed", status);
    }
  });
});

describe("validateCancelReason", () => {
  test("3 to 300 characters, whitespace collapsed", () => {
    const ok = validateCancelReason("  Blood   arrived  ");
    assert.equal(ok.ok && ok.reason, "Blood arrived");
    assert.equal(validateCancelReason("abc").ok, true);
    assert.equal(validateCancelReason("a".repeat(300)).ok, true);
  });

  test("required, too short, too long", () => {
    const code = (v: unknown) => {
      const r = validateCancelReason(v);
      return r.ok ? "ok" : r.errors[0].code;
    };
    assert.equal(code(""), "required");
    assert.equal(code("   "), "required");
    assert.equal(code(undefined), "required");
    assert.equal(code("ab"), "tooShort");
    assert.equal(code("a".repeat(301)), "tooLong");
  });
});

describe("expiry (FR-REQ-04)", () => {
  const needed = new Date("2026-12-04T08:00:00Z");
  test("active requests past needed-by are due", () => {
    assert.equal(isDueForExpiry("open", needed, NOW), true);
    assert.equal(isDueForExpiry("partially_fulfilled", needed, NOW), true);
  });
  test("exactly at needed-by is due", () => {
    assert.equal(isDueForExpiry("open", NOW, NOW), true);
  });
  test("future needed-by is not due", () => {
    assert.equal(isDueForExpiry("open", new Date("2026-12-04T09:00:01Z"), NOW), false);
  });
  test("closed requests are never due", () => {
    for (const s of ["fulfilled", "cancelled", "expired"] as RequestStatus[]) {
      assert.equal(isDueForExpiry(s, needed, NOW), false, s);
    }
  });
  test("accepts an ISO string", () => {
    assert.equal(isDueForExpiry("open", "2026-12-01T00:00:00Z", NOW), true);
  });
});

describe("filters and lists (FR-REQ-09)", () => {
  const mk = (id: string, status: RequestStatus, urgency: ListedRequest["urgency"], neededDay: number, createdDay: number): ListedRequest => ({
    id,
    status,
    urgency,
    neededBy: new Date(Date.UTC(2026, 11, neededDay)).toISOString(),
    createdAt: new Date(Date.UTC(2026, 11, createdDay)).toISOString(),
  });
  const list = [
    mk("planned-open", "open", "Planned", 20, 1),
    mk("urgent-soon", "partially_fulfilled", "Urgent", 8, 2),
    mk("critical-late", "open", "Critical", 15, 3),
    mk("critical-soon", "open", "Critical", 9, 4),
    mk("done-old", "fulfilled", "Urgent", 3, 1),
    mk("cancelled-new", "cancelled", "Planned", 4, 3),
    mk("expired-mid", "expired", "Urgent", 2, 2),
  ];

  test("normalizeFilter falls back to all", () => {
    assert.equal(normalizeFilter(undefined), "all");
    assert.equal(normalizeFilter(null), "all");
    assert.equal(normalizeFilter(""), "all");
    assert.equal(normalizeFilter("bogus"), "all");
    assert.equal(normalizeFilter("open"), "open");
    assert.equal(normalizeFilter(["cancelled", "open"]), "cancelled");
    assert.equal(normalizeFilter("partially_fulfilled"), "partially_fulfilled");
  });

  test("all shows both sections; active ordered by urgency then needed-by", () => {
    const { active, history } = splitRequests(list, "all");
    assert.deepEqual(
      active.map((r) => r.id),
      ["critical-soon", "critical-late", "urgent-soon", "planned-open"],
    );
    assert.deepEqual(
      history.map((r) => r.id),
      ["cancelled-new", "expired-mid", "done-old"],
    );
  });

  test("history is newest first", () => {
    const { history } = splitRequests(list, "all");
    const times = history.map((r) => new Date(r.createdAt).getTime());
    assert.deepEqual([...times].sort((a, b) => b - a), times);
  });

  test("a status pill filters to that status only", () => {
    assert.deepEqual(splitRequests(list, "open").active.map((r) => r.id), ["critical-soon", "critical-late", "planned-open"]);
    assert.equal(splitRequests(list, "open").history.length, 0);
    assert.deepEqual(splitRequests(list, "partially_fulfilled").active.map((r) => r.id), ["urgent-soon"]);
    assert.deepEqual(splitRequests(list, "fulfilled").history.map((r) => r.id), ["done-old"]);
    assert.equal(splitRequests(list, "fulfilled").active.length, 0);
    assert.deepEqual(splitRequests(list, "cancelled").history.map((r) => r.id), ["cancelled-new"]);
    assert.deepEqual(splitRequests(list, "expired").history.map((r) => r.id), ["expired-mid"]);
  });

  test("an empty list is fine", () => {
    assert.deepEqual(splitRequests([], "all"), { active: [], history: [] });
  });

  test("does not change the input array", () => {
    const copy = list.map((r) => r.id);
    splitRequests(list, "all");
    assert.deepEqual(list.map((r) => r.id), copy);
  });
});

describe("donor privacy and offers (H-05, FR-DON-13)", () => {
  test("contact only for willing donors", () => {
    const willing = visibleDonorContact({ response: "willing", donorName: "Ali Raza", donorPhone: "+923001112233" });
    assert.deepEqual(willing, { showContact: true, donorName: "Ali Raza", donorPhone: "+923001112233" });
    for (const response of ["declined", "withdrawn", "no_response", ""]) {
      const hidden = visibleDonorContact({ response, donorName: "Ali Raza", donorPhone: "+923001112233" });
      assert.deepEqual(hidden, { showContact: false, donorName: null, donorPhone: null }, response);
    }
  });

  test("totalOffered sums units and ignores bad values", () => {
    assert.equal(totalOffered([]), 0);
    assert.equal(totalOffered([{ units: 2 }, { units: 3 }]), 5);
    assert.equal(totalOffered([{ units: 2 }, { units: Number.NaN }]), 2);
  });

  test("isUuid", () => {
    assert.equal(isUuid("3f2b8f58-6b54-4a0a-9c8e-0f6a1d2b3c4d"), true);
    assert.equal(isUuid("3F2B8F58-6B54-4A0A-9C8E-0F6A1D2B3C4D"), true);
    assert.equal(isUuid("nope"), false);
    assert.equal(isUuid("' OR 1=1 --"), false);
  });
});
