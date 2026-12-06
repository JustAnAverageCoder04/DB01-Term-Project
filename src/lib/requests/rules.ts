/**
 * Hospital blood request rules (Module 10, screens H-03..H-07), with the delivery date of
 * Module 17.
 *
 * Deliberately framework-free and database-free, like `src/lib/campaigns/rules.ts`, so every
 * rule can be unit-tested directly with `node:test` (see `tests/member-5/unit`). The API routes,
 * the pages and the database layer call these functions; none of them re-implements a rule.
 *
 * SRS references:
 *  - FR-REQ-01  create a request: group, component, units, urgency, needed-by, contact person
 *               and phone. A needed-by time in the past is rejected. No patient information  [A-13, A-16]
 *  - FR-REQ-02  exactly one of five statuses                                                   [A-14]
 *  - FR-REQ-03  partial (with units received), fulfilled, cancelled (with a reason)            [A-15]
 *  - FR-REQ-04  an Open or Partially Fulfilled request expires when its needed-by time passes
 *  - FR-REQ-08  quantity, urgency, needed-by time and delivery date can be changed while the
 *               request is Open or Partially Fulfilled
 *  - FR-REQ-09  closed requests leave the active list but stay in history
 *  - FR-REQ-10  delivery date: required, a calendar date, today (Karachi) or later, and not after
 *               the needed-by date (SRS v1.2)
 *  - DR-01      quantities are never negative; needed-by is later than the creation time
 *  - SRS 4.2    request numbers are unique; final statuses never change
 */

import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  normalizeMobile,
  type BloodComponent,
  type BloodGroup,
} from "../validation";

export { BLOOD_COMPONENTS, BLOOD_GROUPS };
export type { BloodComponent, BloodGroup };

// ---------------------------------------------------------------------------
// Controlled values (SRS 4.2)
// ---------------------------------------------------------------------------

/** FR-REQ-02 / A-14. Stored in lower case, as the administrator reports expect. */
export const REQUEST_STATUSES = [
  "open",
  "partially_fulfilled",
  "fulfilled",
  "cancelled",
  "expired",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** A-13: Critical (within hours), Urgent (about 24 hours), Planned (later). */
export const REQUEST_URGENCIES = ["Critical", "Urgent", "Planned"] as const;
export type RequestUrgency = (typeof REQUEST_URGENCIES)[number];

/** Closed requests: the status can never change again (SRS 4.2). */
export const FINAL_STATUSES: readonly RequestStatus[] = ["fulfilled", "cancelled", "expired"];

/** H-05 outcome buttons: Contacted / Donation completed / Did not donate. */
export const DONOR_OUTCOMES = ["contacted", "donated", "did_not_donate"] as const;
export type DonorOutcome = (typeof DONOR_OUTCOMES)[number];

/** H-07 filter pills. */
export const REQUEST_FILTERS = [
  "all",
  "open",
  "partially_fulfilled",
  "fulfilled",
  "cancelled",
  "expired",
] as const;
export type RequestFilter = (typeof REQUEST_FILTERS)[number];

export const MAX_UNITS = 100;
export const MAX_REASON_LENGTH = 300;
export const MIN_REASON_LENGTH = 3;

// ---------------------------------------------------------------------------
// Karachi time (UTC+5, no daylight saving)
// ---------------------------------------------------------------------------

const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** The Karachi calendar date (YYYY-MM-DD) of an instant. */
export function pktDate(instant: Date | string): string {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return new Date(d.getTime() + PKT_OFFSET_MS).toISOString().slice(0, 10);
}

/** The Karachi clock time (HH:MM) of an instant. */
export function pktTime(instant: Date | string): string {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  return new Date(d.getTime() + PKT_OFFSET_MS).toISOString().slice(11, 16);
}

/** "2026-12-20T10:00" typed in Karachi -> the real instant, or null when it is not a valid date and time. */
export function pktToInstant(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match;
  const asUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  const date = new Date(asUtc - PKT_OFFSET_MS);
  if (Number.isNaN(date.getTime())) return null;
  // Reject impossible dates such as 31 Feb, which Date.UTC silently rolls over.
  const back = new Date(asUtc);
  if (
    back.getUTCFullYear() !== Number(y) ||
    back.getUTCMonth() !== Number(mo) - 1 ||
    back.getUTCDate() !== Number(d) ||
    back.getUTCHours() !== Number(h) ||
    back.getUTCMinutes() !== Number(mi)
  ) {
    return null;
  }
  return date;
}

/** The value for an <input type="datetime-local"> showing a stored instant in Karachi time. */
export function toDateTimeLocal(instant: Date | string): string {
  return `${pktDate(instant)}T${pktTime(instant)}`;
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return (
    date.getUTCFullYear() === Number(y) &&
    date.getUTCMonth() === Number(m) - 1 &&
    date.getUTCDate() === Number(d)
  );
}

// ---------------------------------------------------------------------------
// Request numbers
// ---------------------------------------------------------------------------

/** SRS 4.2 / H-04 sheet: REQ-2026-0001. The counter restarts each Karachi year. */
export function formatRequestNumber(year: number, sequence: number): string {
  return `REQ-${year}-${String(sequence).padStart(4, "0")}`;
}

// ---------------------------------------------------------------------------
// Statuses (FR-REQ-02, FR-REQ-03, A-14)
// ---------------------------------------------------------------------------

export function isRequestStatus(value: string): value is RequestStatus {
  return (REQUEST_STATUSES as readonly string[]).includes(value);
}

export function isFinalStatus(status: RequestStatus): boolean {
  return FINAL_STATUSES.includes(status);
}

/** Open and Partially Fulfilled are the only active statuses (FR-REQ-09). */
export function isActiveStatus(status: RequestStatus): boolean {
  return status === "open" || status === "partially_fulfilled";
}

/** FR-REQ-08 / FR-REQ-10: edits and every status action are allowed only while the request is active. */
export function canEdit(status: RequestStatus): boolean {
  return isActiveStatus(status);
}

export function canCancel(status: RequestStatus): boolean {
  return isActiveStatus(status);
}

/** FR-REQ-07 / A-17: verified blood banks see Open (and still unfilled) requests. */
export function isVisibleToBanks(status: RequestStatus): boolean {
  return isActiveStatus(status);
}

/**
 * A-14: the allowed changes. Open -> Partially Fulfilled / Fulfilled / Cancelled / Expired;
 * Partially Fulfilled -> (more units received) Partially Fulfilled / Fulfilled / Cancelled /
 * Expired. A final status never changes.
 */
export function canTransition(from: RequestStatus, to: RequestStatus): boolean {
  if (isFinalStatus(from)) return false;
  if (from === "open") return to !== "open";
  // partially_fulfilled
  return true;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export type RequestErrorCode =
  | "required"
  | "invalid"
  | "tooLong"
  | "tooShort"
  | "past"
  | "afterNeededBy"
  | "belowReceived"
  | "notAllowed";

export interface RequestFieldError {
  field: string;
  /** A stable code the page translates (never a hard-coded English sentence). */
  code: RequestErrorCode;
}

export interface RequestValues {
  bloodGroup: BloodGroup;
  component: BloodComponent;
  units: number;
  urgency: RequestUrgency;
  /** The real instant (Karachi time typed by the hospital). */
  neededBy: Date;
  /** YYYY-MM-DD */
  deliveryDate: string;
  contactPerson: string;
  /** E.164, e.g. +923001234567 */
  contactPhone: string;
  collectionBankId: string | null;
}

export type RequestValidation =
  | { ok: true; values: RequestValues }
  | { ok: false; errors: RequestFieldError[] };

type Raw = unknown;

function text(value: Raw): string {
  return typeof value === "string" ? value.trim() : "";
}

/** True for a missing value or a blank string; a number (even 0) counts as given. */
function isBlank(value: Raw): boolean {
  return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
}

function whole(value: Raw): number | null {
  if (typeof value === "number") return Number.isInteger(value) ? value : null;
  if (typeof value === "string" && /^\d{1,6}$/.test(value.trim())) return Number(value.trim());
  return null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function checkUnits(value: Raw, errors: RequestFieldError[]): number | null {
  if (isBlank(value)) {
    errors.push({ field: "units", code: "required" });
    return null;
  }
  const units = whole(value);
  if (units === null || units < 1 || units > MAX_UNITS) {
    errors.push({ field: "units", code: "invalid" });
    return null;
  }
  return units;
}

function checkUrgency(value: Raw, errors: RequestFieldError[]): RequestUrgency | null {
  const urgency = text(value);
  if (urgency === "") {
    errors.push({ field: "urgency", code: "required" });
    return null;
  }
  if (!(REQUEST_URGENCIES as readonly string[]).includes(urgency)) {
    errors.push({ field: "urgency", code: "invalid" });
    return null;
  }
  return urgency as RequestUrgency;
}

/** FR-REQ-01 / DR-01: required, a real date and time, and later than now. */
function checkNeededBy(value: Raw, now: Date, errors: RequestFieldError[]): Date | null {
  const raw = text(value);
  if (raw === "") {
    errors.push({ field: "neededBy", code: "required" });
    return null;
  }
  const instant = pktToInstant(raw);
  if (!instant) {
    errors.push({ field: "neededBy", code: "invalid" });
    return null;
  }
  if (instant.getTime() <= now.getTime()) {
    errors.push({ field: "neededBy", code: "past" });
    return null;
  }
  return instant;
}

/**
 * FR-REQ-10 / DR-01: required, a calendar date, not earlier than today in Karachi, and not later
 * than the needed-by date. The same date as the needed-by date is allowed.
 */
export function checkDeliveryDate(
  value: Raw,
  neededBy: Date | null,
  now: Date,
  errors: RequestFieldError[],
): string | null {
  const raw = text(value);
  if (raw === "") {
    errors.push({ field: "deliveryDate", code: "required" });
    return null;
  }
  if (!isCalendarDate(raw)) {
    errors.push({ field: "deliveryDate", code: "invalid" });
    return null;
  }
  if (raw < pktDate(now)) {
    errors.push({ field: "deliveryDate", code: "past" });
    return null;
  }
  if (neededBy && raw > pktDate(neededBy)) {
    errors.push({ field: "deliveryDate", code: "afterNeededBy" });
    return null;
  }
  return raw;
}

/**
 * FR-REQ-01: validates the H-03 form. Every error carries the field and a stable code; nothing
 * is stored when any field is wrong (the form shows what to correct, UC-04 2a).
 */
export function validateRequestInput(
  input: Record<string, unknown>,
  now: Date = new Date(),
): RequestValidation {
  const errors: RequestFieldError[] = [];

  const bloodGroup = text(input.bloodGroup);
  if (bloodGroup === "") errors.push({ field: "bloodGroup", code: "required" });
  else if (!(BLOOD_GROUPS as readonly string[]).includes(bloodGroup))
    errors.push({ field: "bloodGroup", code: "invalid" });

  const component = text(input.component);
  if (component === "") errors.push({ field: "component", code: "required" });
  else if (!(BLOOD_COMPONENTS as readonly string[]).includes(component))
    errors.push({ field: "component", code: "invalid" });

  const units = checkUnits(input.units, errors);
  const urgency = checkUrgency(input.urgency, errors);
  const neededBy = checkNeededBy(input.neededBy, now, errors);
  const deliveryDate = checkDeliveryDate(input.deliveryDate, neededBy, now, errors);

  const contactPerson = text(input.contactPerson).replace(/\s+/g, " ");
  if (contactPerson === "") errors.push({ field: "contactPerson", code: "required" });
  else if (contactPerson.length < 2) errors.push({ field: "contactPerson", code: "tooShort" });
  else if (contactPerson.length > 100) errors.push({ field: "contactPerson", code: "tooLong" });

  const rawPhone = text(input.contactPhone);
  let contactPhone: string | null = null;
  if (rawPhone === "") errors.push({ field: "contactPhone", code: "required" });
  else {
    contactPhone = normalizeMobile(rawPhone);
    if (!contactPhone) errors.push({ field: "contactPhone", code: "invalid" });
  }

  const bank = text(input.collectionBankId);
  let collectionBankId: string | null = null;
  if (bank !== "") {
    if (!isUuid(bank)) errors.push({ field: "collectionBankId", code: "invalid" });
    else collectionBankId = bank;
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    values: {
      bloodGroup: bloodGroup as BloodGroup,
      component: component as BloodComponent,
      units: units as number,
      urgency: urgency as RequestUrgency,
      neededBy: neededBy as Date,
      deliveryDate: deliveryDate as string,
      contactPerson,
      contactPhone: contactPhone as string,
      collectionBankId,
    },
  };
}

// ---------------------------------------------------------------------------
// FR-REQ-08 / FR-REQ-10: editing
// ---------------------------------------------------------------------------

export interface StoredRequestFields {
  status: RequestStatus;
  units: number;
  unitsReceived: number;
  urgency: RequestUrgency;
  neededBy: Date | string;
  deliveryDate: string;
}

export interface EditValues {
  units: number;
  urgency: RequestUrgency;
  neededBy: Date;
  deliveryDate: string;
  /** The optional "Change reason" of the H-06 sheet. */
  reason: string | null;
}

export type EditValidation =
  | { ok: true; values: EditValues }
  | { ok: false; errors: RequestFieldError[] };

/**
 * H-06: only quantity, urgency, needed-by and delivery date can change, and only while the request is
 * Open or Partially Fulfilled. The quantity cannot drop to or below the units already received. The
 * delivery date follows the creation rules (today or later, not after needed-by).
 */
export function validateEditInput(
  input: Record<string, unknown>,
  current: StoredRequestFields,
  now: Date = new Date(),
): EditValidation {
  if (!canEdit(current.status)) {
    return { ok: false, errors: [{ field: "status", code: "notAllowed" }] };
  }
  const errors: RequestFieldError[] = [];

  const units = checkUnits(input.units, errors);
  if (units !== null && units <= current.unitsReceived && current.unitsReceived > 0) {
    errors.push({ field: "units", code: "belowReceived" });
  }
  const urgency = checkUrgency(input.urgency, errors);

  // An unchanged needed-by time is never re-checked against "now": a request that is still active has
  // a needed-by time in the future, and a hospital that only changes the quantity must not be blocked.
  const rawNeeded = text(input.neededBy);
  const currentNeeded = typeof current.neededBy === "string" ? new Date(current.neededBy) : current.neededBy;
  let neededBy: Date | null;
  if (rawNeeded !== "" && rawNeeded === toDateTimeLocal(currentNeeded)) {
    neededBy = currentNeeded;
    if (neededBy.getTime() <= now.getTime()) {
      errors.push({ field: "neededBy", code: "past" });
      neededBy = null;
    }
  } else {
    neededBy = checkNeededBy(input.neededBy, now, errors);
  }

  // The same rule for an unchanged delivery date: it was valid when saved and is still allowed.
  const rawDelivery = text(input.deliveryDate);
  let deliveryDate: string | null;
  if (rawDelivery !== "" && rawDelivery === current.deliveryDate) {
    deliveryDate = rawDelivery;
    if (neededBy && deliveryDate > pktDate(neededBy)) {
      errors.push({ field: "deliveryDate", code: "afterNeededBy" });
      deliveryDate = null;
    }
  } else {
    deliveryDate = checkDeliveryDate(input.deliveryDate, neededBy, now, errors);
  }

  const reason = text(input.reason);
  if (reason.length > MAX_REASON_LENGTH) errors.push({ field: "reason", code: "tooLong" });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    values: {
      units: units as number,
      urgency: urgency as RequestUrgency,
      neededBy: neededBy as Date,
      deliveryDate: deliveryDate as string,
      reason: reason === "" ? null : reason,
    },
  };
}

export interface FieldChange {
  field: "units" | "urgency" | "neededBy" | "deliveryDate";
  from: string | number;
  to: string | number;
}

/** What actually changed, for the history entry and the responders' notice (FR-REQ-08). */
export function changedFields(current: StoredRequestFields, next: EditValues): FieldChange[] {
  const changes: FieldChange[] = [];
  if (current.units !== next.units) changes.push({ field: "units", from: current.units, to: next.units });
  if (current.urgency !== next.urgency)
    changes.push({ field: "urgency", from: current.urgency, to: next.urgency });
  const before = new Date(current.neededBy).getTime();
  if (before !== next.neededBy.getTime()) {
    changes.push({
      field: "neededBy",
      from: new Date(current.neededBy).toISOString(),
      to: next.neededBy.toISOString(),
    });
  }
  if (current.deliveryDate !== next.deliveryDate)
    changes.push({ field: "deliveryDate", from: current.deliveryDate, to: next.deliveryDate });
  return changes;
}

// ---------------------------------------------------------------------------
// FR-REQ-03: status actions on H-05
// ---------------------------------------------------------------------------

export type StatusActionValidation =
  | { ok: true; unitsReceived: number }
  | { ok: false; errors: RequestFieldError[] };

/**
 * "Mark partial": the hospital enters the total number of units received so far. It must be a whole
 * number of at least 1, more than the units already recorded, and fewer than the units requested
 * (all units received is "Fulfilled").
 */
export function validatePartialUnits(
  value: Raw,
  current: Pick<StoredRequestFields, "status" | "units" | "unitsReceived">,
): StatusActionValidation {
  if (!isActiveStatus(current.status)) {
    return { ok: false, errors: [{ field: "status", code: "notAllowed" }] };
  }
  if (isBlank(value)) {
    return { ok: false, errors: [{ field: "unitsReceived", code: "required" }] };
  }
  const received = whole(value);
  if (received === null || received < 1 || received >= current.units) {
    return { ok: false, errors: [{ field: "unitsReceived", code: "invalid" }] };
  }
  if (received <= current.unitsReceived) {
    return { ok: false, errors: [{ field: "unitsReceived", code: "belowReceived" }] };
  }
  return { ok: true, unitsReceived: received };
}

export type ReasonValidation =
  | { ok: true; reason: string }
  | { ok: false; errors: RequestFieldError[] };

/** FR-REQ-03: cancelling needs a reason of 3 to 300 characters. */
export function validateCancelReason(value: Raw): ReasonValidation {
  const reason = text(value).replace(/\s+/g, " ");
  if (reason === "") return { ok: false, errors: [{ field: "reason", code: "required" }] };
  if (reason.length < MIN_REASON_LENGTH)
    return { ok: false, errors: [{ field: "reason", code: "tooShort" }] };
  if (reason.length > MAX_REASON_LENGTH)
    return { ok: false, errors: [{ field: "reason", code: "tooLong" }] };
  return { ok: true, reason };
}

export function isDonorOutcome(value: string): value is DonorOutcome {
  return (DONOR_OUTCOMES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// FR-REQ-04: expiry
// ---------------------------------------------------------------------------

/** True when an active request's needed-by time has passed. */
export function isDueForExpiry(
  status: RequestStatus,
  neededBy: Date | string,
  now: Date = new Date(),
): boolean {
  if (!isActiveStatus(status)) return false;
  const needed = typeof neededBy === "string" ? new Date(neededBy) : neededBy;
  return needed.getTime() <= now.getTime();
}

// ---------------------------------------------------------------------------
// FR-REQ-09: the lists
// ---------------------------------------------------------------------------

export function isRequestFilter(value: string): value is RequestFilter {
  return (REQUEST_FILTERS as readonly string[]).includes(value);
}

/** Anything unknown falls back to "all", so a bad query string never breaks H-07. */
export function normalizeFilter(value: string | string[] | undefined | null): RequestFilter {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && isRequestFilter(first) ? first : "all";
}

export interface ListedRequest {
  id: string;
  status: RequestStatus;
  urgency: RequestUrgency;
  neededBy: Date | string;
  createdAt: Date | string;
}

/** Urgent first, then the one needed soonest; used for the active list. */
const URGENCY_RANK: Record<RequestUrgency, number> = { Critical: 0, Urgent: 1, Planned: 2 };

export function compareActive(a: ListedRequest, b: ListedRequest): number {
  const byUrgency = URGENCY_RANK[a.urgency] - URGENCY_RANK[b.urgency];
  if (byUrgency !== 0) return byUrgency;
  return new Date(a.neededBy).getTime() - new Date(b.neededBy).getTime();
}

/**
 * FR-REQ-09: splits a hospital's requests into the active list (Open and Partially Fulfilled) and the
 * history (Fulfilled, Cancelled, Expired), then applies the status pill. A pill for a closed status
 * shows only history; "All" shows both sections.
 */
export function splitRequests<T extends ListedRequest>(
  requests: T[],
  filter: RequestFilter,
): { active: T[]; history: T[] } {
  const matches = (r: T) => filter === "all" || r.status === filter;
  const active = requests
    .filter((r) => isActiveStatus(r.status) && matches(r))
    .sort(compareActive);
  const history = requests
    .filter((r) => isFinalStatus(r.status) && matches(r))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return { active, history };
}

// ---------------------------------------------------------------------------
// H-05: privacy of the donor rows (FR-DON-13)
// ---------------------------------------------------------------------------

export interface ResponseRow {
  response: string;
  donorName: string | null;
  donorPhone: string | null;
}

/**
 * FR-DON-13: contact details exist on screen only for a donor who responded Willing. A Declined or
 * withdrawn response never reveals a name or phone number, whatever the database holds.
 */
export function visibleDonorContact<T extends ResponseRow>(
  row: T,
): { showContact: boolean; donorName: string | null; donorPhone: string | null } {
  const willing = row.response === "willing";
  return {
    showContact: willing,
    donorName: willing ? row.donorName : null,
    donorPhone: willing ? row.donorPhone : null,
  };
}

/** The total of units the willing banks offered, for the H-05 summary. */
export function totalOffered(offers: { units: number }[]): number {
  return offers.reduce((sum, offer) => sum + (Number.isFinite(offer.units) ? offer.units : 0), 0);
}
