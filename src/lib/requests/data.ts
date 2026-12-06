import "server-only";

import { query, transaction, type DbClient } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { relationExists } from "@/lib/admin/db-utils";
import { searchAvailability } from "@/lib/search/data";
import type { BloodBankResult } from "@/lib/search/rules";
import { createNotification } from "@/lib/notifications";
import { notifyBanksOfNewRequest, notifyRequestChanged } from "@/lib/notifications/request-service";
import type { RequestNotificationRequest } from "@/lib/notifications/request-events";
import {
  canCancel,
  canEdit,
  changedFields,
  formatRequestNumber,
  isActiveStatus,
  pktDate,
  splitRequests,
  validateEditInput,
  validatePartialUnits,
  visibleDonorContact,
  type DonorOutcome,
  type EditValues,
  type RequestFieldError,
  type RequestFilter,
  type RequestStatus,
  type RequestUrgency,
  type RequestValues,
} from "./rules";

/**
 * Database access for hospital blood requests (Module 10). Every decision lives in `./rules`.
 *
 * Ownership: a hospital only ever reads and changes its OWN requests; every query below carries the
 * hospital's organization id (A-12, FR-ADM-01). Notification delivery is Module 14 (Member 1); the
 * donor responses and blood-bank offers shown on H-05 are written by Modules 13 and 12 (Members 4
 * and 3), so they are read here only when their tables exist and never break the page when they do
 * not (see `loadWillingDonors` and `loadBankOffers`).
 */

// ---------------------------------------------------------------------------
// Row mapping
// ---------------------------------------------------------------------------

interface RequestRow {
  id: string;
  request_number: string;
  hospital_organization_id: string;
  hospital_name: string;
  hospital_area: string | null;
  hospital_address: string;
  hospital_verified: boolean;
  blood_group: string;
  component: string;
  units: number | string;
  units_received: number | string;
  urgency: RequestUrgency;
  status: RequestStatus;
  needed_by: Date | string;
  delivery_date: string;
  contact_person: string;
  contact_phone: string;
  collection_bank_id: string | null;
  collection_bank_name: string | null;
  collection_bank_verified: boolean | null;
  created_at: Date | string;
  updated_at: Date | string;
  fulfilled_at: Date | string | null;
  cancelled_at: Date | string | null;
  cancel_reason: string | null;
  expired_at: Date | string | null;
}

const SELECT = `
  SELECT r.id, r.request_number, r.hospital_organization_id,
         h.name AS hospital_name, h.area AS hospital_area, h.address_karachi AS hospital_address,
         (h.verification_status = 'verified') AS hospital_verified,
         r.blood_group, r.component, r.units, r.units_received, r.urgency, r.status,
         r.needed_by, to_char(r.delivery_date, 'YYYY-MM-DD') AS delivery_date,
         r.contact_person, r.contact_phone,
         r.collection_bank_id, b.name AS collection_bank_name,
         (b.verification_status = 'verified') AS collection_bank_verified,
         r.created_at, r.updated_at, r.fulfilled_at, r.cancelled_at, r.cancel_reason, r.expired_at
    FROM requests r
    JOIN organizations h ON h.id = r.hospital_organization_id
    LEFT JOIN organizations b ON b.id = r.collection_bank_id`;

function iso(value: Date | string): string {
  return new Date(value).toISOString();
}

export interface HospitalRequest {
  id: string;
  requestNumber: string;
  hospitalOrganizationId: string;
  hospitalName: string;
  hospitalArea: string;
  hospitalVerified: boolean;
  bloodGroup: string;
  component: string;
  units: number;
  unitsReceived: number;
  urgency: RequestUrgency;
  status: RequestStatus;
  neededBy: string;
  deliveryDate: string;
  contactPerson: string;
  contactPhone: string;
  collectionBankId: string | null;
  collectionBankName: string | null;
  collectionBankVerified: boolean;
  createdAt: string;
  updatedAt: string;
  fulfilledAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  expiredAt: string | null;
}

function toRequest(row: RequestRow): HospitalRequest {
  return {
    id: row.id,
    requestNumber: row.request_number,
    hospitalOrganizationId: row.hospital_organization_id,
    hospitalName: row.hospital_name,
    hospitalArea: (row.hospital_area && row.hospital_area.trim()) || row.hospital_address,
    hospitalVerified: Boolean(row.hospital_verified),
    bloodGroup: row.blood_group,
    component: row.component,
    units: Number(row.units),
    unitsReceived: Number(row.units_received),
    urgency: row.urgency,
    status: row.status,
    neededBy: iso(row.needed_by),
    deliveryDate: row.delivery_date,
    contactPerson: row.contact_person,
    contactPhone: row.contact_phone,
    collectionBankId: row.collection_bank_id,
    collectionBankName: row.collection_bank_name,
    collectionBankVerified: Boolean(row.collection_bank_verified),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    fulfilledAt: row.fulfilled_at ? iso(row.fulfilled_at) : null,
    cancelledAt: row.cancelled_at ? iso(row.cancelled_at) : null,
    cancelReason: row.cancel_reason,
    expiredAt: row.expired_at ? iso(row.expired_at) : null,
  };
}

/** The payload Module 14 turns into the bilingual notice (FR-NOT-08): no patient information. */
export function toNoticeRequest(request: HospitalRequest, link: string): RequestNotificationRequest {
  return {
    requestId: request.id,
    requestNumber: request.requestNumber,
    bloodGroup: request.bloodGroup,
    component: request.component,
    units: request.units,
    urgency: request.urgency,
    hospitalName: request.hospitalName,
    hospitalVerified: request.hospitalVerified,
    neededBy: request.neededBy,
    deliveryDate: request.deliveryDate,
    area: request.hospitalArea,
    link,
  };
}

const DONOR_LINK = (id: string) => `/donor/requests/${id}`;
const BANK_LINK = "/bank/requests";
const HOSPITAL_LINK = (id: string) => `/hospital/requests/${id}`;

// ---------------------------------------------------------------------------
// FR-REQ-04 / 10.9: expiry (lazy, like the campaign auto-complete)
// ---------------------------------------------------------------------------

/**
 * Marks every Open or Partially Fulfilled request whose needed-by time has passed as Expired, records
 * the change in its history, and tells the people who were notified or responded. Safe to call from
 * any page or route: each request is updated once (the status guard makes a second call a no-op), and
 * a notification failure never undoes the expiry. Returns the number of requests expired.
 */
export async function sweepExpiredRequests(now: Date = new Date()): Promise<number> {
  const due = await query<{ id: string; status: RequestStatus }>(
    `SELECT id, status FROM requests
      WHERE status IN ('open', 'partially_fulfilled') AND needed_by <= $1::timestamptz
      ORDER BY needed_by ASC
      LIMIT 200`,
    [now.toISOString()],
  );

  let expired = 0;
  for (const row of due.rows) {
    const changed = await transaction(async (tx) => {
      const updated = await tx.query<{ id: string }>(
        `UPDATE requests
            SET status = 'expired', expired_at = $2::timestamptz, updated_at = $2::timestamptz
          WHERE id = $1 AND status IN ('open', 'partially_fulfilled')
          RETURNING id`,
        [row.id, now.toISOString()],
      );
      if (updated.rows.length === 0) return false;
      await tx.query(
        `INSERT INTO request_history (request_id, event, from_status, to_status, reason, details)
         VALUES ($1, 'status_changed', $2, 'expired', 'needed_by_passed', '{"automatic": true}'::jsonb)`,
        [row.id, row.status],
      );
      return true;
    });
    if (!changed) continue;
    expired += 1;

    await recordAudit({
      actorUserId: null,
      actorRole: null,
      action: "request_expired",
      entityType: "request",
      entityId: row.id,
      details: { from: row.status },
    });
    await notifyClosure(row.id, "expired", null, "expired");
  }
  return expired;
}

// ---------------------------------------------------------------------------
// Who is told about a change (FR-REQ-08, FR-NOT-09, 14.5)
// ---------------------------------------------------------------------------

interface Audience {
  donorUserIds: string[];
  bankOrganizationIds: string[];
}

/**
 * The donors and blood banks that were notified about the request or that responded to it. Notified
 * users come from the notification rows Module 14 already stores for the request, so this needs no
 * table of Modules 12 or 13; responders are added when their tables exist.
 */
async function loadAudience(requestId: string): Promise<Audience> {
  const donorUserIds = new Set<string>();
  const bankOrganizationIds = new Set<string>();

  const notified = await query<{ user_id: string; role: string; organization_id: string | null }>(
    `SELECT DISTINCT u.id AS user_id, u.role, u.organization_id
       FROM notifications n
       JOIN users u ON u.id = n.user_id
      WHERE n.request_id = $1
        AND n.category IN ('request_broadcast', 'request_match', 'request_offer', 'request_response')
        AND u.role IN ('donor', 'blood_bank')`,
    [requestId],
  );
  for (const row of notified.rows) {
    if (row.role === "donor") donorUserIds.add(row.user_id);
    else if (row.organization_id) bankOrganizationIds.add(row.organization_id);
  }

  try {
    if (await relationExists("request_responses")) {
      const responders = await query<{ user_id: string }>(
        `SELECT DISTINCT d.user_id
           FROM request_responses rr
           JOIN donors d ON d.id = rr.donor_id
          WHERE rr.request_id = $1`,
        [requestId],
      );
      for (const row of responders.rows) donorUserIds.add(row.user_id);
    }
    if (await relationExists("request_offers")) {
      const offers = await query<{ organization_id: string }>(
        `SELECT DISTINCT bank_organization_id AS organization_id FROM request_offers WHERE request_id = $1`,
        [requestId],
      );
      for (const row of offers.rows) bankOrganizationIds.add(row.organization_id);
    }
  } catch (error) {
    console.error("[requests] could not read responders or offers", error);
  }
  return { donorUserIds: [...donorUserIds], bankOrganizationIds: [...bankOrganizationIds] };
}

/** Sends the edit or closure notice to donors (donor link) and banks (bank link) separately. */
async function notifyAudience(
  request: HospitalRequest,
  kind: "request_updated" | "request_closed",
  status: string,
  reason: string | null,
  version: string,
): Promise<void> {
  try {
    const audience = await loadAudience(request.id);
    if (audience.donorUserIds.length > 0) {
      await notifyRequestChanged(toNoticeRequest(request, DONOR_LINK(request.id)), {
        donorUserIds: audience.donorUserIds,
        bankOrganizationIds: [],
        kind,
        status,
        reason,
        version,
      });
    }
    if (audience.bankOrganizationIds.length > 0) {
      await notifyRequestChanged(toNoticeRequest(request, BANK_LINK), {
        donorUserIds: [],
        bankOrganizationIds: audience.bankOrganizationIds,
        kind,
        status,
        reason,
        version,
      });
    }
  } catch (error) {
    // The change is already committed; a notification problem must never undo it.
    console.error("[requests] notification failed", error);
  }
}

async function notifyClosure(
  requestId: string,
  status: "cancelled" | "fulfilled" | "expired",
  reason: string | null,
  version: string,
): Promise<void> {
  const request = await getRequestById(requestId);
  if (!request) return;
  await notifyAudience(request, "request_closed", status, reason, `${version}:${status}`);
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export async function getRequestById(requestId: string): Promise<HospitalRequest | null> {
  const { rows } = await query<RequestRow>(`${SELECT} WHERE r.id = $1`, [requestId]);
  return rows[0] ? toRequest(rows[0]) : null;
}

/** A hospital's own request, or null (also null for another hospital's request: it is simply not found). */
export async function getOwnRequest(
  hospitalOrganizationId: string,
  requestId: string,
): Promise<HospitalRequest | null> {
  const { rows } = await query<RequestRow>(
    `${SELECT} WHERE r.id = $1 AND r.hospital_organization_id = $2`,
    [requestId, hospitalOrganizationId],
  );
  return rows[0] ? toRequest(rows[0]) : null;
}

/** H-07 / H-01: every request of the hospital, split into active and history (FR-REQ-09). */
export async function listOwnRequests(
  hospitalOrganizationId: string,
  filter: RequestFilter = "all",
): Promise<{ active: HospitalRequest[]; history: HospitalRequest[]; total: number }> {
  const { rows } = await query<RequestRow>(
    `${SELECT} WHERE r.hospital_organization_id = $1 ORDER BY r.created_at DESC LIMIT 500`,
    [hospitalOrganizationId],
  );
  const all = rows.map(toRequest);
  const { active, history } = splitRequests(all, filter);
  return { active, history, total: all.length };
}

/** Counts per status for the H-07 pills. */
export async function countOwnRequests(
  hospitalOrganizationId: string,
): Promise<Record<RequestStatus, number>> {
  const { rows } = await query<{ status: RequestStatus; count: string }>(
    `SELECT status, count(*)::text AS count FROM requests
      WHERE hospital_organization_id = $1 GROUP BY status`,
    [hospitalOrganizationId],
  );
  const counts: Record<RequestStatus, number> = {
    open: 0,
    partially_fulfilled: 0,
    fulfilled: 0,
    cancelled: 0,
    expired: 0,
  };
  for (const row of rows) counts[row.status] = Number(row.count);
  return counts;
}

export interface HistoryEntry {
  id: string;
  event: "created" | "edited" | "status_changed";
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  reason: string | null;
  details: Record<string, unknown>;
  actorName: string | null;
  createdAt: string;
}

/** FR-REQ-05: the status history shown to the requesting hospital. */
export async function loadHistory(requestId: string): Promise<HistoryEntry[]> {
  const { rows } = await query<{
    id: string;
    event: HistoryEntry["event"];
    from_status: RequestStatus | null;
    to_status: RequestStatus | null;
    reason: string | null;
    details: unknown;
    actor_name: string | null;
    created_at: Date | string;
  }>(
    `SELECT h.id, h.event, h.from_status, h.to_status, h.reason, h.details,
            u.full_name AS actor_name, h.created_at
       FROM request_history h
       LEFT JOIN users u ON u.id = h.actor_user_id
      WHERE h.request_id = $1
      ORDER BY h.created_at ASC, h.id ASC`,
    [requestId],
  );
  return rows.map((row) => ({
    id: row.id,
    event: row.event,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    reason: row.reason,
    details: (typeof row.details === "string" ? JSON.parse(row.details) : row.details) as Record<
      string,
      unknown
    >,
    actorName: row.actor_name,
    createdAt: iso(row.created_at),
  }));
}

export interface BankOffer {
  id: string;
  bankName: string;
  bankVerified: boolean;
  bankPhone: string | null;
  units: number;
  reservedUnits: number;
  status: string;
  createdAt: string;
}

/**
 * 10.11 / 12.5: the offers blood banks made against this request. The offers table belongs to Module 12
 * (Member 3). Until it exists - or if its shape differs from the contract in
 * docs/member-5/MODULE-10-HOSPITAL-REQUESTS.md - H-05 shows the empty state instead of failing.
 */
export async function loadBankOffers(requestId: string): Promise<BankOffer[]> {
  try {
    if (!(await relationExists("request_offers"))) return [];
    const { rows } = await query<{
      id: string;
      bank_name: string;
      verified: boolean;
      phone: string | null;
      units: number | string;
      reserved_units: number | string | null;
      status: string | null;
      created_at: Date | string;
    }>(
      `SELECT o.id, b.name AS bank_name, (b.verification_status = 'verified') AS verified,
              b.official_phone AS phone, o.units, o.reserved_units, o.status, o.created_at
         FROM request_offers o
         JOIN organizations b ON b.id = o.bank_organization_id
        WHERE o.request_id = $1
        ORDER BY o.created_at DESC`,
      [requestId],
    );
    return rows
      .filter((row) => (row.status ?? "active") !== "withdrawn")
      .map((row) => ({
        id: row.id,
        bankName: row.bank_name,
        bankVerified: Boolean(row.verified),
        bankPhone: row.phone,
        units: Number(row.units),
        reservedUnits: Number(row.reserved_units ?? 0),
        status: row.status ?? "active",
        createdAt: iso(row.created_at),
      }));
  } catch (error) {
    console.error("[requests] could not read bank offers", error);
    return [];
  }
}

export interface WillingDonor {
  donorId: string;
  name: string;
  phone: string | null;
  bloodGroup: string | null;
  area: string | null;
  respondedAt: string;
  outcome: DonorOutcome | null;
}

/**
 * 10.11 / 13.9: donors who responded Willing, with contact details only for them (FR-DON-13). The
 * responses table belongs to Module 13 (Member 4). Declined, withdrawn and not-yet-responded donors are
 * never returned, so no name or phone can leak even by mistake.
 */
export async function loadWillingDonors(requestId: string): Promise<WillingDonor[]> {
  try {
    if (!(await relationExists("request_responses"))) return [];
    const { rows } = await query<{
      donor_id: string;
      response: string;
      name: string | null;
      mobile: string | null;
      blood_group: string | null;
      area: string | null;
      responded_at: Date | string;
      outcome: DonorOutcome | null;
    }>(
      `SELECT rr.donor_id, rr.response, d.name, d.mobile, d.blood_group, d.area,
              COALESCE(rr.responded_at, rr.created_at) AS responded_at, o.outcome
         FROM request_responses rr
         JOIN donors d ON d.id = rr.donor_id
         LEFT JOIN request_donor_outcomes o
                ON o.request_id = rr.request_id AND o.donor_id = rr.donor_id
        WHERE rr.request_id = $1 AND rr.response = 'willing' AND d.deleted_at IS NULL
        ORDER BY COALESCE(rr.responded_at, rr.created_at) ASC`,
      [requestId],
    );
    return rows
      .map((row) => {
        const visible = visibleDonorContact({
          response: row.response,
          donorName: row.name,
          donorPhone: row.mobile,
        });
        return { row, visible };
      })
      .filter(({ visible }) => visible.showContact)
      .map(({ row, visible }) => ({
        donorId: row.donor_id,
        name: visible.donorName ?? "",
        phone: visible.donorPhone,
        bloodGroup: row.blood_group,
        area: row.area,
        respondedAt: iso(row.responded_at),
        outcome: row.outcome,
      }));
  } catch (error) {
    console.error("[requests] could not read donor responses", error);
    return [];
  }
}

/** H-04: the number of potential donors notified (Module 13 stores matches; 0 until it does). */
export async function countNotifiedDonors(requestId: string): Promise<number> {
  try {
    if (await relationExists("request_matches")) {
      const { rows } = await query<{ count: string }>(
        "SELECT count(*)::text AS count FROM request_matches WHERE request_id = $1 AND notified = true",
        [requestId],
      );
      return Number(rows[0]?.count ?? 0);
    }
    const { rows } = await query<{ count: string }>(
      `SELECT count(DISTINCT n.user_id)::text AS count
         FROM notifications n JOIN users u ON u.id = n.user_id
        WHERE n.request_id = $1 AND n.category = 'request_match' AND u.role = 'donor'`,
      [requestId],
    );
    return Number(rows[0]?.count ?? 0);
  } catch (error) {
    console.error("[requests] could not count matches", error);
    return 0;
  }
}

/** FR-REQ-06 / H-04: verified banks that currently report matching available units (FR-INV-07). */
export async function findMatchingBanks(request: {
  bloodGroup: string;
  component: string;
}): Promise<BloodBankResult[]> {
  const search = await searchAvailability({
    bloodGroup: request.bloodGroup as never,
    component: request.component as never,
  });
  return search.results;
}

/** H-03 "Collection blood bank (optional)": the verified blood banks the hospital can choose. */
export async function listCollectionBanks(): Promise<{ id: string; name: string; area: string | null }[]> {
  const { rows } = await query<{ id: string; name: string; area: string | null }>(
    `SELECT id, name, area FROM organizations
      WHERE type = 'blood_bank' AND verification_status = 'verified'
      ORDER BY name ASC`,
  );
  return rows;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

async function nextRequestNumber(tx: DbClient, now: Date): Promise<string> {
  const year = Number(pktDate(now).slice(0, 4));
  const { rows } = await tx.query<{ last_value: number | string }>(
    `INSERT INTO request_counters (year, last_value) VALUES ($1, 1)
     ON CONFLICT (year) DO UPDATE SET last_value = request_counters.last_value + 1
     RETURNING last_value`,
    [year],
  );
  return formatRequestNumber(year, Number(rows[0].last_value));
}

export type CreateResult =
  | { ok: true; id: string; requestNumber: string }
  | { ok: false; code: "bank_not_found" };

/**
 * FR-REQ-01 / UC-04 steps 2-4: stores the request as Open with a unique number and its first history
 * entry, then (outside the transaction) tells the banks that hold matching stock. A collection bank must
 * be a verified blood bank.
 */
export async function createRequest(input: {
  hospitalOrganizationId: string;
  userId: string;
  values: RequestValues;
  now?: Date;
}): Promise<CreateResult> {
  const now = input.now ?? new Date();
  const v = input.values;

  if (v.collectionBankId) {
    const bank = await query<{ id: string }>(
      `SELECT id FROM organizations
        WHERE id = $1 AND type = 'blood_bank' AND verification_status = 'verified'`,
      [v.collectionBankId],
    );
    if (bank.rows.length === 0) return { ok: false, code: "bank_not_found" };
  }

  const created = await transaction(async (tx) => {
    const requestNumber = await nextRequestNumber(tx, now);
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO requests
         (request_number, hospital_organization_id, created_by, blood_group, component, units,
          urgency, status, needed_by, delivery_date, contact_person, contact_phone, collection_bank_id,
          created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', $8::timestamptz, $9::date, $10, $11, $12,
               $13::timestamptz, $13::timestamptz)
       RETURNING id`,
      [
        requestNumber,
        input.hospitalOrganizationId,
        input.userId,
        v.bloodGroup,
        v.component,
        v.units,
        v.urgency,
        v.neededBy.toISOString(),
        v.deliveryDate,
        v.contactPerson,
        v.contactPhone,
        v.collectionBankId,
        now.toISOString(),
      ],
    );
    const id = rows[0].id;
    await tx.query(
      `INSERT INTO request_history (request_id, event, from_status, to_status, details, actor_user_id, created_at)
       VALUES ($1, 'created', NULL, 'open', $2::jsonb, $3, $4::timestamptz)`,
      [
        id,
        JSON.stringify({
          bloodGroup: v.bloodGroup,
          component: v.component,
          units: v.units,
          urgency: v.urgency,
          deliveryDate: v.deliveryDate,
        }),
        input.userId,
        now.toISOString(),
      ],
    );
    return { id, requestNumber };
  });

  // FR-REQ-07: tell the verified banks that hold matching stock. This is best effort: the request exists
  // whether or not a notification could be written, and Member 1's dedupe key makes a repeat harmless.
  try {
    const request = await getRequestById(created.id);
    if (request) {
      const banks = await findMatchingBanks(request);
      await notifyBanksOfNewRequest(
        toNoticeRequest(request, BANK_LINK),
        banks.map((bank) => bank.organizationId),
      );
    }
  } catch (error) {
    console.error("[requests] bank notification failed", error);
  }

  return { ok: true, ...created };
}

export type ChangeResult =
  | { ok: true; request: HospitalRequest }
  | { ok: false; code: "not_found" | "not_allowed" | "validation"; errors?: RequestFieldError[] };

/**
 * FR-REQ-08 / FR-REQ-10 / 10.6: edit quantity, urgency, needed-by and delivery date of an active request.
 * The change is stored, recorded in the history with what it was and what it became, and the donors and
 * banks that were notified or responded are told.
 */
export async function editRequest(input: {
  hospitalOrganizationId: string;
  requestId: string;
  userId: string;
  body: Record<string, unknown>;
  now?: Date;
}): Promise<ChangeResult & { changes?: ReturnType<typeof changedFields> }> {
  const now = input.now ?? new Date();

  const outcome = await transaction(async (tx) => {
    const { rows } = await tx.query<RequestRow>(
      `${SELECT} WHERE r.id = $1 AND r.hospital_organization_id = $2 FOR UPDATE OF r`,
      [input.requestId, input.hospitalOrganizationId],
    );
    if (rows.length === 0) return { ok: false as const, code: "not_found" as const };
    const current = toRequest(rows[0]);
    if (!canEdit(current.status)) return { ok: false as const, code: "not_allowed" as const };

    const validation = validateEditInput(input.body, current, now);
    if (!validation.ok) {
      return { ok: false as const, code: "validation" as const, errors: validation.errors };
    }
    const next: EditValues = validation.values;
    const changes = changedFields(current, next);
    if (changes.length === 0) {
      return { ok: true as const, request: current, changes, unchanged: true as const };
    }

    await tx.query(
      `UPDATE requests
          SET units = $2, urgency = $3, needed_by = $4::timestamptz, delivery_date = $5::date,
              updated_at = $6::timestamptz
        WHERE id = $1`,
      [
        current.id,
        next.units,
        next.urgency,
        next.neededBy.toISOString(),
        next.deliveryDate,
        now.toISOString(),
      ],
    );
    await tx.query(
      `INSERT INTO request_history (request_id, event, from_status, to_status, reason, details, actor_user_id, created_at)
       VALUES ($1, 'edited', $2, $2, $3, $4::jsonb, $5, $6::timestamptz)`,
      [
        current.id,
        current.status,
        next.reason,
        JSON.stringify({ changes }),
        input.userId,
        now.toISOString(),
      ],
    );
    return { ok: true as const, request: current, changes, unchanged: false as const };
  });

  if (!outcome.ok) return outcome;
  const fresh = await getRequestById(input.requestId);
  if (!fresh) return { ok: false, code: "not_found" };

  if (!("unchanged" in outcome) || !outcome.unchanged) {
    const reason = validationReason(input.body);
    await notifyAudience(
      fresh,
      "request_updated",
      fresh.status,
      reason,
      `edit:${new Date(fresh.updatedAt).getTime()}`,
    );
  }
  return { ok: true, request: fresh, changes: outcome.changes };
}

function validationReason(body: Record<string, unknown>): string | null {
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  return reason === "" ? null : reason.slice(0, 300);
}

export type StatusResult =
  | { ok: true; request: HospitalRequest }
  | { ok: false; code: "not_found" | "not_allowed" | "validation"; errors?: RequestFieldError[] };

async function lockOwn(
  tx: DbClient,
  hospitalOrganizationId: string,
  requestId: string,
): Promise<HospitalRequest | null> {
  const { rows } = await tx.query<RequestRow>(
    `${SELECT} WHERE r.id = $1 AND r.hospital_organization_id = $2 FOR UPDATE OF r`,
    [requestId, hospitalOrganizationId],
  );
  return rows[0] ? toRequest(rows[0]) : null;
}

/** FR-REQ-03: "Mark partial" with the number of units received so far. */
export async function markPartial(input: {
  hospitalOrganizationId: string;
  requestId: string;
  userId: string;
  unitsReceived: unknown;
  now?: Date;
}): Promise<StatusResult> {
  const now = input.now ?? new Date();
  const result = await transaction(async (tx): Promise<StatusResult & { from?: RequestStatus }> => {
    const current = await lockOwn(tx, input.hospitalOrganizationId, input.requestId);
    if (!current) return { ok: false, code: "not_found" };
    if (!isActiveStatus(current.status)) return { ok: false, code: "not_allowed" };
    const validation = validatePartialUnits(input.unitsReceived, current);
    if (!validation.ok) return { ok: false, code: "validation", errors: validation.errors };

    await tx.query(
      `UPDATE requests
          SET status = 'partially_fulfilled', units_received = $2, updated_at = $3::timestamptz
        WHERE id = $1`,
      [current.id, validation.unitsReceived, now.toISOString()],
    );
    await tx.query(
      `INSERT INTO request_history (request_id, event, from_status, to_status, details, actor_user_id, created_at)
       VALUES ($1, 'status_changed', $2, 'partially_fulfilled', $3::jsonb, $4, $5::timestamptz)`,
      [
        current.id,
        current.status,
        JSON.stringify({ unitsReceived: validation.unitsReceived, units: current.units }),
        input.userId,
        now.toISOString(),
      ],
    );
    return { ok: true, request: current, from: current.status };
  });
  if (!result.ok) return result;

  const fresh = await getRequestById(input.requestId);
  if (!fresh) return { ok: false, code: "not_found" };
  await notifyAudience(
    fresh,
    "request_updated",
    "partially_fulfilled",
    null,
    `partial:${fresh.unitsReceived}:${new Date(fresh.updatedAt).getTime()}`,
  );
  return { ok: true, request: fresh };
}

/** FR-REQ-03: "Mark fulfilled"; every requested unit is counted as received. */
export async function markFulfilled(input: {
  hospitalOrganizationId: string;
  requestId: string;
  userId: string;
  now?: Date;
}): Promise<StatusResult> {
  const now = input.now ?? new Date();
  const result = await transaction(async (tx): Promise<StatusResult> => {
    const current = await lockOwn(tx, input.hospitalOrganizationId, input.requestId);
    if (!current) return { ok: false, code: "not_found" };
    if (!isActiveStatus(current.status)) return { ok: false, code: "not_allowed" };

    await tx.query(
      `UPDATE requests
          SET status = 'fulfilled', units_received = units, fulfilled_at = $2::timestamptz,
              updated_at = $2::timestamptz
        WHERE id = $1`,
      [current.id, now.toISOString()],
    );
    await tx.query(
      `INSERT INTO request_history (request_id, event, from_status, to_status, details, actor_user_id, created_at)
       VALUES ($1, 'status_changed', $2, 'fulfilled', $3::jsonb, $4, $5::timestamptz)`,
      [current.id, current.status, JSON.stringify({ units: current.units }), input.userId, now.toISOString()],
    );
    return { ok: true, request: current };
  });
  if (!result.ok) return result;

  const fresh = await getRequestById(input.requestId);
  if (!fresh) return { ok: false, code: "not_found" };
  await notifyAudience(fresh, "request_closed", "fulfilled", null, "fulfilled");
  return { ok: true, request: fresh };
}

/** FR-REQ-03 / 10.7: cancel with a reason; responders and notified banks are told. */
export async function cancelRequest(input: {
  hospitalOrganizationId: string;
  requestId: string;
  userId: string;
  reason: string;
  now?: Date;
}): Promise<StatusResult> {
  const now = input.now ?? new Date();
  const result = await transaction(async (tx): Promise<StatusResult> => {
    const current = await lockOwn(tx, input.hospitalOrganizationId, input.requestId);
    if (!current) return { ok: false, code: "not_found" };
    if (!canCancel(current.status)) return { ok: false, code: "not_allowed" };

    await tx.query(
      `UPDATE requests
          SET status = 'cancelled', cancelled_at = $2::timestamptz, cancel_reason = $3,
              updated_at = $2::timestamptz
        WHERE id = $1`,
      [current.id, now.toISOString(), input.reason],
    );
    await tx.query(
      `INSERT INTO request_history (request_id, event, from_status, to_status, reason, actor_user_id, created_at)
       VALUES ($1, 'status_changed', $2, 'cancelled', $3, $4, $5::timestamptz)`,
      [current.id, current.status, input.reason, input.userId, now.toISOString()],
    );
    return { ok: true, request: current };
  });
  if (!result.ok) return result;

  const fresh = await getRequestById(input.requestId);
  if (!fresh) return { ok: false, code: "not_found" };
  await notifyAudience(fresh, "request_closed", "cancelled", input.reason, "cancelled");
  return { ok: true, request: fresh };
}

export type OutcomeResult =
  | { ok: true }
  | { ok: false; code: "not_found" | "not_willing" };

/** H-05 outcome buttons: one outcome per willing donor, changeable by the hospital. */
export async function recordDonorOutcome(input: {
  hospitalOrganizationId: string;
  requestId: string;
  donorId: string;
  userId: string;
  outcome: DonorOutcome;
}): Promise<OutcomeResult> {
  const own = await getOwnRequest(input.hospitalOrganizationId, input.requestId);
  if (!own) return { ok: false, code: "not_found" };

  // The outcome buttons exist only for a donor who responded Willing (FR-DON-13).
  const willing = await loadWillingDonors(input.requestId);
  if (!willing.some((donor) => donor.donorId === input.donorId)) {
    return { ok: false, code: "not_willing" };
  }

  await query(
    `INSERT INTO request_donor_outcomes (request_id, donor_id, outcome, recorded_by)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (request_id, donor_id)
     DO UPDATE SET outcome = EXCLUDED.outcome, recorded_by = EXCLUDED.recorded_by, recorded_at = now()`,
    [input.requestId, input.donorId, input.outcome, input.userId],
  );

  // FR-NOT-03: "Donation completed" is added to the donor's history as an entry recorded by the
  // organization (one per request and donor); any other outcome removes it again.
  if (input.outcome === "donated") {
    await query(
      `INSERT INTO donation_history (donor_id, donated_on, place, source, recorded_by_organization_id, request_id)
       VALUES ($1, $2::date, $3, 'recorded_by_org', $4, $5)
       ON CONFLICT (request_id, donor_id) WHERE request_id IS NOT NULL AND donor_id IS NOT NULL DO NOTHING`,
      [input.donorId, pktDate(new Date()), own.hospitalName, input.hospitalOrganizationId, input.requestId],
    );
  } else {
    await query(
      "DELETE FROM donation_history WHERE request_id = $1 AND donor_id = $2 AND source = 'recorded_by_org'",
      [input.requestId, input.donorId],
    );
  }
  return { ok: true };
}

/**
 * A-05 / FR-ADM-04: an administrator hid (cancelled) this request after a report. The hospital's active
 * users get a bilingual notice with the request number and the reason (never any patient information),
 * and the donors and banks that were notified or responded get the usual closure notice. Called by
 * `/api/admin/flags/resolve` after the cancel has been committed, so a failure here never undoes it.
 */
export async function notifyRequestHidden(requestId: string, reason: string): Promise<void> {
  const request = await getRequestById(requestId);
  if (!request) return;

  const users = await query<{ id: string }>(
    "SELECT id FROM users WHERE organization_id = $1 AND status = 'active'",
    [request.hospitalOrganizationId],
  );
  for (const user of users.rows) {
    await createNotification({
      userId: user.id,
      category: "request_closed",
      titleEn: "Blood request cancelled by an administrator",
      titleUr: "منتظم نے خون کی درخواست منسوخ کر دی",
      bodyEn: `Your request ${request.requestNumber} was cancelled after a report. Reason: ${reason}`,
      bodyUr: `آپ کی درخواست ${request.requestNumber} رپورٹ کے بعد منسوخ کر دی گئی۔ وجہ: ${reason}`,
      link: HOSPITAL_LINK(request.id),
      requestId: request.id,
      dedupeKey: `request_hidden:${request.id}:${user.id}`,
    });
  }
  await notifyAudience(request, "request_closed", "cancelled", reason, "hidden");
}
