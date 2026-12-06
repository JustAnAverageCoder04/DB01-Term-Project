/**
 * Unit tests for Module 14 - request notification rules (Member 1, Sprint 2).
 *
 * SRS references:
 *  - FR-NOT-04  every notification stored in the in-platform notification centre
 *  - FR-NOT-05  SMS where technically feasible, respecting the recipient's channels
 *  - FR-NOT-06  WhatsApp where technically feasible
 *  - FR-NOT-07  channel policy by urgency                                   [A-24]
 *  - FR-NOT-08  request notification content and required fields            [A-16]
 *  - FR-NOT-09  edited / fulfilled / cancelled / expired notices
 *  - FR-NOT-10  delivery status, retry and duplicate prevention
 *  - FR-DON-07  no donor matching for Planned requests
 *  - FR-REQ-07  banks receive notices for matching requests
 *
 * These tests cover the pure rules; the database service is exercised by the
 * application (it imports `server-only` and can therefore not run here).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DELIVERY_ATTEMPTS,
  RETRY_WINDOW_MS,
  buildRequestNotification,
  categoryFor,
  dedupeKeyFor,
  externalChannels,
  isRequestNotificationCategory,
  requestCategoryLabelKey,
  shouldRetryDelivery,
  type RequestNotificationEvent,
  type RequestNotificationRequest,
} from "../../../src/lib/notifications/request-events.ts";

const request: RequestNotificationRequest = {
  requestId: "8f14e45f-ceea-467f-b4a8-0b5a3e5f0f01",
  requestNumber: "REQ-2026-0001",
  bloodGroup: "O-",
  component: "Red blood cells",
  units: 4,
  urgency: "Critical",
  hospitalName: "Aga Khan University Hospital",
  hospitalVerified: true,
  neededBy: "2026-12-20T10:00:00.000Z",
  deliveryDate: "2026-12-19",
  area: "Saddar",
  link: "/hospital/requests/8f14e45f-ceea-467f-b4a8-0b5a3e5f0f01",
};

function event(overrides: Partial<RequestNotificationRequest> = {}): RequestNotificationEvent {
  return { kind: "new_request", request: { ...request, ...overrides } };
}

const newRequest = buildRequestNotification(event());
const donorMatch = buildRequestNotification({ kind: "donor_match", request });
const updated = buildRequestNotification({
  kind: "request_updated",
  request,
  status: "partially_fulfilled",
  reason: null,
});
const closed = buildRequestNotification({
  kind: "request_closed",
  request,
  status: "cancelled",
  reason: "Collected directly from the blood bank",
});
const response = buildRequestNotification({
  kind: "donor_response",
  request,
  donor: {
    donorName: "Ali Raza",
    bloodGroup: "O-",
    area: "Saddar",
    phone: "+923009876543",
    response: "willing",
  },
});
const declined = buildRequestNotification({
  kind: "donor_response",
  request,
  donor: {
    donorName: "Ali Raza",
    bloodGroup: "O-",
    area: "Saddar",
    phone: "+923009876543",
    response: "declined",
  },
});
const offer = buildRequestNotification({
  kind: "bank_offer",
  request,
  offer: { bankName: "Karachi Blood Bank", units: 2, reservedUnits: 2, phone: "+923001111002" },
});

test("category mapping matches the notification centre categories", () => {
  assert.equal(categoryFor(event()), "request_broadcast");
  assert.equal(categoryFor({ kind: "donor_match", request }), "request_match");
  assert.equal(categoryFor({ kind: "donor_response", request, donor: { donorName: "A", bloodGroup: "O-", area: "Saddar", phone: null, response: "willing" } }), "request_response");
  assert.equal(categoryFor({ kind: "bank_offer", request, offer: { bankName: "B", units: 1, reservedUnits: 0 } }), "request_offer");
  assert.equal(categoryFor({ kind: "request_updated", request, status: "open" }), "request_updated");
  assert.equal(categoryFor({ kind: "request_closed", request, status: "fulfilled" }), "request_closed");
});

test("category label keys are the notification-centre keys", () => {
  assert.equal(requestCategoryLabelKey("request_broadcast"), "notif.category.request_broadcast");
  assert.equal(requestCategoryLabelKey("request_offer"), "notif.category.request_offer");
});

test("request categories are recognised and other categories are not", () => {
  assert.equal(isRequestNotificationCategory("request_match"), true);
  assert.equal(isRequestNotificationCategory("campaign"), false);
  assert.equal(isRequestNotificationCategory("general"), false);
});

test("new-request notice contains every FR-NOT-08 field", () => {
  assert.match(newRequest.bodyEn, /O- Red blood cells/);
  assert.match(newRequest.bodyEn, /4 unit\(s\)/);
  assert.match(newRequest.bodyEn, /Aga Khan University Hospital/);
  assert.match(newRequest.bodyEn, /Verified/);
  assert.match(newRequest.bodyEn, /Critical/);
  assert.match(newRequest.bodyEn, /REQ-2026-0001/);
  assert.match(newRequest.bodyEn, /Saddar/);
  assert.equal(newRequest.link, request.link);
});

test("new-request notice states the delivery date and needed-by date", () => {
  assert.match(newRequest.bodyEn, /Needed by/);
  assert.match(newRequest.bodyEn, /Delivery date/);
  assert.match(newRequest.bodyEn, /19 Dec 2026/);
});

test("Urdu request notice is translated, not left in English", () => {
  assert.equal(newRequest.titleUr, "خون کی نئی درخواست");
  assert.match(newRequest.bodyUr, /یونٹ/);
  assert.match(newRequest.bodyUr, /آپ کے بلڈ بینک/);
  assert.match(newRequest.bodyUr, /REQ-2026-0001/);
});

test("no request notice contains patient information", () => {
  for (const content of [newRequest, donorMatch, updated, closed, response, declined, offer]) {
    assert.doesNotMatch(content.titleEn, /patient/i);
    assert.doesNotMatch(content.bodyEn, /patient/i);
    assert.doesNotMatch(content.bodyUr, /مریض/);
  }
});

test("donor match notice tells the donor it is a potential match", () => {
  assert.match(donorMatch.bodyEn, /potential match/i);
  assert.match(donorMatch.bodyUr, /ممکنہ مماثلت/);
});

test("updated notice shows the new status", () => {
  assert.match(updated.bodyEn, /Partially fulfilled/);
  assert.match(updated.bodyEn, /REQ-2026-0001/);
  assert.match(updated.bodyUr, /جزوی طور پر پوری/);
});

test("closed notice includes the closure reason", () => {
  assert.match(closed.bodyEn, /Cancelled/);
  assert.match(closed.bodyEn, /Collected directly from the blood bank/);
  assert.match(closed.bodyUr, /منسوخ/);
});

test("willing response reveals donor details after consent, declined does not", () => {
  assert.match(response.bodyEn, /Ali Raza/);
  assert.match(response.bodyEn, /\+923009876543/);
  assert.match(response.bodyEn, /willing/i);

  assert.doesNotMatch(declined.bodyEn, /Ali Raza/);
  assert.doesNotMatch(declined.bodyEn, /\+923009876543/);
  assert.match(declined.bodyEn, /declined/i);
});

test("bank offer notice shows the bank, units and reserved units", () => {
  assert.match(offer.bodyEn, /Karachi Blood Bank/);
  assert.match(offer.bodyEn, /2 unit\(s\)/);
  assert.match(offer.bodyEn, /2 reserved/);
  assert.match(offer.bodyEn, /\+923001111002/);
});

test("new-request SMS uses SMS only when the bank enabled it", () => {
  const on = externalChannels(event(), "bank", { sms: true, whatsapp: false });
  const off = externalChannels(event(), "bank", { sms: false, whatsapp: true });
  assert.deepEqual(on, ["sms"]);
  assert.deepEqual(off, []);
});

test("Critical donor notice uses every enabled external channel", () => {
  assert.deepEqual(externalChannels({ kind: "donor_match", request }, "donor", { sms: true, whatsapp: true }), [
    "sms",
    "whatsapp",
  ]);
  assert.deepEqual(externalChannels({ kind: "donor_match", request }, "donor", { sms: true, whatsapp: false }), [
    "sms",
  ]);
  assert.deepEqual(externalChannels({ kind: "donor_match", request }, "donor", { sms: false, whatsapp: false }), []);
});

test("Urgent donor notice follows the same enabled-channel rule", () => {
  const urgent = { kind: "donor_match" as const, request: { ...request, urgency: "Urgent" as const } };
  assert.deepEqual(externalChannels(urgent, "donor", { sms: true, whatsapp: true }), ["sms", "whatsapp"]);
});

test("Planned requests never produce donor matching notices", () => {
  const planned = { kind: "donor_match" as const, request: { ...request, urgency: "Planned" as const } };
  assert.deepEqual(externalChannels(planned, "donor", { sms: true, whatsapp: true }), []);
});

test("hospital notices stay in the platform", () => {
  assert.deepEqual(externalChannels({ kind: "donor_response", request, donor: { donorName: "A", bloodGroup: "O-", area: "Saddar", phone: null, response: "willing" } }, "hospital", { sms: true, whatsapp: true }), []);
  assert.deepEqual(externalChannels({ kind: "bank_offer", request, offer: { bankName: "B", units: 1, reservedUnits: 0 } }, "hospital", { sms: true, whatsapp: true }), []);
});

test("change notices reach donors on SMS and WhatsApp but banks only on SMS", () => {
  assert.deepEqual(externalChannels({ kind: "request_closed", request, status: "cancelled" }, "donor", { sms: true, whatsapp: true }), ["sms", "whatsapp"]);
  assert.deepEqual(externalChannels({ kind: "request_closed", request, status: "cancelled" }, "bank", { sms: true, whatsapp: true }), ["sms"]);
});

test("dedupe keys are stable for the same event, version and recipient", () => {
  const first = dedupeKeyFor(event(), "created", "user-1");
  const second = dedupeKeyFor(event(), "created", "user-1");
  assert.equal(first, second);
  assert.equal(first.includes("request_broadcast"), true);
  assert.equal(first.includes("user-1"), true);
});

test("dedupe keys differ per recipient and per version", () => {
  assert.notEqual(dedupeKeyFor(event(), "created", "user-1"), dedupeKeyFor(event(), "created", "user-2"));
  assert.notEqual(
    dedupeKeyFor({ kind: "request_updated", request, status: "open" }, "v1", "user-1"),
    dedupeKeyFor({ kind: "request_updated", request, status: "open" }, "v2", "user-1"),
  );
});

test("each event kind has its own dedupe prefix", () => {
  const prefixes = ["request_broadcast", "request_match", "request_update", "request_close", "request_response", "request_offer"];
  const values = [
    dedupeKeyFor(event(), "v", "u"),
    dedupeKeyFor({ kind: "donor_match", request }, "v", "u"),
    dedupeKeyFor({ kind: "request_updated", request, status: "open" }, "v", "u"),
    dedupeKeyFor({ kind: "request_closed", request, status: "open" }, "v", "u"),
    dedupeKeyFor({ kind: "donor_response", request, donor: { donorName: "A", bloodGroup: "O-", area: "Saddar", phone: null, response: "willing" } }, "v", "u"),
    dedupeKeyFor({ kind: "bank_offer", request, offer: { bankName: "B", units: 1, reservedUnits: 0 } }, "v", "u"),
  ];
  for (let index = 0; index < values.length; index += 1) {
    assert.equal(values[index].startsWith(prefixes[index] + ":"), true, values[index]);
  }
});

test("delivery retry is allowed three times inside five minutes", () => {
  const now = new Date("2026-11-28T12:00:00.000Z");
  assert.equal(shouldRetryDelivery({ attempts: 0, firstFailedAt: new Date("2026-11-28T11:59:00.000Z"), now }), true);
  assert.equal(shouldRetryDelivery({ attempts: 2, firstFailedAt: new Date("2026-11-28T11:58:00.000Z"), now }), true);
  assert.equal(shouldRetryDelivery({ attempts: MAX_DELIVERY_ATTEMPTS, firstFailedAt: new Date("2026-11-28T11:59:00.000Z"), now }), false);
});

test("delivery retry stops after the five-minute window", () => {
  assert.equal(RETRY_WINDOW_MS, 5 * 60 * 1000);
  assert.equal(
    shouldRetryDelivery({
      attempts: 1,
      firstFailedAt: new Date("2026-11-28T11:59:00.000Z"),
      now: new Date("2026-11-28T12:00:00.000Z"),
    }),
    true,
  );
  assert.equal(
    shouldRetryDelivery({
      attempts: 1,
      firstFailedAt: new Date("2026-11-28T11:58:00.000Z"),
      now: new Date("2026-11-28T12:06:00.000Z"),
    }),
    false,
  );
});

test("missing or invalid first-failure time never retries", () => {
  assert.equal(shouldRetryDelivery({ attempts: 1, firstFailedAt: null }), false);
  assert.equal(shouldRetryDelivery({ attempts: 1, firstFailedAt: "not-a-date" }), false);
});

test("delivery date can be omitted before Module 17 is delivered", () => {
  const beforeDeliveryDate = buildRequestNotification({
    kind: "new_request",
    request: { ...request, deliveryDate: null },
  });
  assert.doesNotMatch(beforeDeliveryDate.bodyEn, /Delivery date:/);
});
