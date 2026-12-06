import "server-only";

import { query, transaction } from "@/lib/db";
import { loadAdminSettings } from "@/lib/admin/settings-data";
import { relationExists } from "@/lib/admin/db-utils";
import { notifyDonorsOfMatch, notifyHospitalOfResponse } from "@/lib/notifications/request-service";
import { getRequestById, toNoticeRequest, type HospitalRequest } from "@/lib/requests/data";
import { isActiveStatus, pktDate } from "@/lib/requests/rules";
import type { DonorProfile } from "@/lib/donor/data";
import {
  acceptsResponses,
  compareForDonor,
  escalationDue,
  findPotentialMatches,
  firstWave,
  nextBatch,
  nextResponseState,
  relevantDistanceKm,
  triggersMatching,
  unitsStillNeeded,
  type AreaPoint,
  type CompatibilityConfig,
  type EscalationKind,
  type MatchDonor,
  type MatchRequest,
  type MatchingConfig,
  type MatchUrgency,
  type ResponseAction,
  type ResponseState,
} from "./rules";

/**
 * Database access for donor matching, the donor's request list and responses (Module 13).
 * Every decision lives in `./rules`; this file loads the inputs, stores the result and sends the
 * notices through Member 1's Module 14 service.
 *
 * Privacy (FR-DON-12): the only thing a hospital can read about matches is how many donors were
 * notified. A donor's name and phone are read, for the hospital, only from `loadWillingDonors` in
 * `requests/data.ts`, which returns a donor only while the current response is Willing.
 */

const DONOR_LINK = (id: string) => `/donor/requests/${id}`;
const HOSPITAL_LINK = (id: string) => `/hospital/requests/${id}`;

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

export interface MatchingContext {
  config: MatchingConfig;
  compatibility: CompatibilityConfig;
  areas: AreaPoint[];
}

/** The administrator's A-08 values in the shape the pure rules use. */
export async function loadMatchingContext(): Promise<MatchingContext> {
  const settings = await loadAdminSettings();
  const m = settings.matching;
  return {
    config: {
      criticalDistanceKm: m.critical_distance_km,
      urgentDistanceKm: m.urgent_distance_km,
      criticalExtensionKm: m.critical_distance_extension_km,
      proximityWeight: m.proximity_weight,
      recencyWeight: m.recency_weight,
      recencyCapDays: m.recency_cap_days,
      minimumNotificationIntervalDays: m.minimum_notification_interval_days,
      urgentEscalationAfterHours: m.urgent_escalation_after_hours,
      urgentEscalationBatch: m.urgent_escalation_batch,
      criticalEscalationAfterMinutes: m.critical_escalation_after_minutes,
    },
    compatibility: {
      donorToRecipient: settings.compatibility.donor_to_recipient,
      sameGroupComponents: settings.compatibility.same_group_components,
    },
    areas: settings.areas.map((a) => ({ name: a.name_en, lat: a.lat, lng: a.lng })),
  };
}

interface CandidateRow {
  donor_id: string;
  user_id: string;
  blood_group: string | null;
  area: string | null;
  availability: "available" | "not_available";
  notify_urgent: boolean;
  active: boolean;
  last_donation: string | null;
  has_responded: boolean;
}

/** Every registered, not-deleted donor with what matching needs to know about them. */
async function loadCandidates(requestId: string): Promise<MatchDonor[]> {
  const { rows } = await query<CandidateRow>(
    `SELECT d.id AS donor_id, d.user_id, d.blood_group, d.area, d.availability, d.notify_urgent,
            (u.status = 'active') AS active,
            (SELECT to_char(max(h.donated_on), 'YYYY-MM-DD') FROM donation_history h WHERE h.donor_id = d.id)
              AS last_donation,
            EXISTS (SELECT 1 FROM request_responses rr
                     WHERE rr.request_id = $1 AND rr.donor_id = d.id) AS has_responded
       FROM donors d
       JOIN users u ON u.id = d.user_id
      WHERE d.deleted_at IS NULL AND d.blood_group IS NOT NULL AND d.area IS NOT NULL`,
    [requestId],
  );
  return rows.map((row) => ({
    donorId: row.donor_id,
    userId: row.user_id,
    bloodGroup: row.blood_group,
    area: row.area,
    availability: row.availability,
    notifyUrgent: row.notify_urgent,
    accountActive: Boolean(row.active),
    lastDonationOn: row.last_donation,
    hasResponded: Boolean(row.has_responded),
  }));
}

function toMatchRequest(request: HospitalRequest): MatchRequest {
  return {
    bloodGroup: request.bloodGroup,
    component: request.component,
    urgency: request.urgency,
    area: request.hospitalArea,
  };
}

// ---------------------------------------------------------------------------
// FR-DON-07 / FR-DON-10 / FR-NOT-11: running matching
// ---------------------------------------------------------------------------

export interface MatchingRun {
  /** Potential matches found by this run (new or already stored). */
  potential: number;
  /** Donors told by this run. */
  notified: number;
}

export interface MatchingOptions {
  now?: Date;
  /** 1 for the creation (or urgency change) run; 2 for an escalation. */
  wave?: 1 | 2;
  /** Add the Critical escalation distance (FR-NOT-11). */
  extended?: boolean;
  /** Urgent escalation: notify the NEXT batch instead of filling the first one. */
  nextBatch?: boolean;
}

/**
 * Finds the potential matches of a Critical or Urgent request, stores them with rank and score, and
 * notifies the ones due in this wave. Safe to run again: a donor who already has a match row keeps it
 * and is never told twice. Planned and closed requests are ignored (FR-DON-07).
 */
export async function runMatching(requestId: string, options: MatchingOptions = {}): Promise<MatchingRun> {
  const now = options.now ?? new Date();
  const request = await getRequestById(requestId);
  if (!request || !isActiveStatus(request.status) || !triggersMatching(request.urgency)) {
    return { potential: 0, notified: 0 };
  }

  const context = await loadMatchingContext();
  const donors = await loadCandidates(requestId);
  const ranked = findPotentialMatches({
    request: toMatchRequest(request),
    donors,
    areas: context.areas,
    compatibility: context.compatibility,
    config: context.config,
    today: pktDate(now),
    extended: options.extended,
  });

  // Store (or refresh) every potential match; "notified" is never reset by a refresh.
  for (const match of ranked) {
    await query(
      `INSERT INTO request_matches (request_id, donor_id, score, proximity, recency, distance_km, suppressed)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (request_id, donor_id) DO UPDATE SET
         score = EXCLUDED.score, proximity = EXCLUDED.proximity, recency = EXCLUDED.recency,
         distance_km = EXCLUDED.distance_km, suppressed = EXCLUDED.suppressed`,
      [requestId, match.donorId, match.score, match.proximity, match.recency, match.distanceKm, match.suppressed],
    );
  }
  await query(
    `UPDATE request_matches m SET rank = r.position
       FROM (SELECT id, row_number() OVER (ORDER BY score DESC, distance_km ASC, donor_id) AS position
               FROM request_matches WHERE request_id = $1) r
      WHERE m.id = r.id`,
    [requestId],
  );

  const already = await query<{ donor_id: string }>(
    "SELECT donor_id FROM request_matches WHERE request_id = $1 AND notified = true",
    [requestId],
  );
  const alreadyNotified = new Set(already.rows.map((row) => row.donor_id));
  const pending = ranked.filter((match) => !alreadyNotified.has(match.donorId));

  let due: typeof ranked;
  if (request.urgency === "Critical") {
    due = firstWave("Critical", pending, context.config);
  } else if (options.nextBatch) {
    due = nextBatch(pending, alreadyNotified, (m) => m.donorId, context.config);
  } else {
    // The first batch: fill up to the batch size, counting donors who were already told.
    const slots = Math.max(0, context.config.urgentEscalationBatch - alreadyNotified.size);
    due = firstWave("Urgent", pending, context.config).slice(0, slots);
  }

  let notified = 0;
  if (due.length > 0) {
    try {
      await notifyDonorsOfMatch(toNoticeRequest(request, DONOR_LINK(request.id)), due.map((m) => m.userId));
      await query(
        `UPDATE request_matches
            SET notified = true, notified_at = $3::timestamptz, wave = $4
          WHERE request_id = $1 AND donor_id = ANY($2::uuid[])`,
        [requestId, due.map((m) => m.donorId), now.toISOString(), options.wave ?? 1],
      );
      notified = due.length;
    } catch (error) {
      console.error("[matching] could not notify donors", error);
    }
  }
  return { potential: ranked.length, notified };
}

/** Best-effort wrapper for create / edit: a matching problem must never undo the request itself. */
export async function runMatchingSafely(requestId: string): Promise<MatchingRun> {
  try {
    return await runMatching(requestId);
  } catch (error) {
    console.error("[matching] run failed", error);
    return { potential: 0, notified: 0 };
  }
}

// ---------------------------------------------------------------------------
// FR-NOT-11: escalation (lazy, like the expiry sweep: no background scheduler)
// ---------------------------------------------------------------------------

async function willingCount(requestId: string): Promise<number> {
  const { rows } = await query<{ count: string }>(
    "SELECT count(*)::text AS count FROM request_responses WHERE request_id = $1 AND response = 'willing'",
    [requestId],
  );
  return Number(rows[0]?.count ?? 0);
}

/**
 * Runs every escalation that has come due. Urgent: after 2 hours with fewer Willing donors than units
 * needed, the next 50. Critical: after 30 minutes unmet, the distance grows by 10 km and the newly
 * matched donors are told. Each escalation is recorded first, so two pages loading at once run it once.
 * Returns the number of escalations performed.
 */
export async function sweepEscalations(now: Date = new Date()): Promise<number> {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM requests
      WHERE status IN ('open', 'partially_fulfilled') AND urgency IN ('Critical', 'Urgent')`,
  );
  if (rows.length === 0) return 0;

  // A Critical or Urgent request that has no match rows yet (for example one created before donors were
  // registered, or seeded demo data) is matched now, so it is never silently skipped.
  for (const row of rows) {
    try {
      const stored = await query("SELECT 1 FROM request_matches WHERE request_id = $1 LIMIT 1", [row.id]);
      if (stored.rows.length === 0) await runMatching(row.id, { now });
    } catch (error) {
      console.error("[matching] initial matching failed", error);
    }
  }
  const context = await loadMatchingContext();
  let performed = 0;

  for (const row of rows) {
    try {
      const request = await getRequestById(row.id);
      if (!request) continue;
      const done = await query<{ kind: EscalationKind }>(
        "SELECT kind FROM request_escalations WHERE request_id = $1",
        [request.id],
      );
      const kind = escalationDue({
        urgency: request.urgency as MatchUrgency,
        active: isActiveStatus(request.status),
        createdAt: request.createdAt,
        willingCount: await willingCount(request.id),
        unitsNeeded: unitsStillNeeded(request.units, request.unitsReceived),
        alreadyDone: done.rows.map((r) => r.kind),
        config: context.config,
        now,
      });
      if (!kind) continue;

      const claimed = await query<{ id: string }>(
        `INSERT INTO request_escalations (request_id, kind) VALUES ($1, $2)
         ON CONFLICT (request_id, kind) DO NOTHING RETURNING id`,
        [request.id, kind],
      );
      if (claimed.rows.length === 0) continue; // another page ran it a moment ago

      const run = await runMatching(request.id, {
        now,
        wave: 2,
        extended: kind === "critical_extended_distance",
        nextBatch: kind === "urgent_next_batch",
      });
      await query("UPDATE request_escalations SET notified = $2 WHERE id = $1", [claimed.rows[0].id, run.notified]);
      performed += 1;
    } catch (error) {
      console.error("[matching] escalation failed", error);
    }
  }
  return performed;
}

// ---------------------------------------------------------------------------
// FR-DON-12: what the hospital may know before a donor responds
// ---------------------------------------------------------------------------

/** H-04: only a COUNT of the donors who were notified; never an identity. */
export async function countNotifiedMatches(requestId: string): Promise<number> {
  const { rows } = await query<{ count: string }>(
    "SELECT count(*)::text AS count FROM request_matches WHERE request_id = $1 AND notified = true",
    [requestId],
  );
  return Number(rows[0]?.count ?? 0);
}

// ---------------------------------------------------------------------------
// FR-DON-13: the donor's list and detail
// ---------------------------------------------------------------------------

export interface DonorRequestView {
  id: string;
  requestNumber: string;
  hospitalName: string;
  hospitalArea: string;
  hospitalVerified: boolean;
  bloodGroup: string;
  component: string;
  units: number;
  unitsReceived: number;
  urgency: MatchUrgency;
  status: string;
  neededBy: string;
  deliveryDate: string;
  distanceKm: number | null;
  /** The donor's current response, if any. */
  response: ResponseState | null;
  /** When the donor's response last changed. */
  respondedAt: string | null;
  /** The request can still be answered (it is Open or Partially Fulfilled). */
  open: boolean;
}

interface ListRow {
  id: string;
  response: ResponseState | null;
  responded_at: Date | string | null;
}

function toView(
  request: HospitalRequest,
  distanceKm: number | null,
  response: ResponseState | null,
  respondedAt: Date | string | null,
): DonorRequestView {
  return {
    id: request.id,
    requestNumber: request.requestNumber,
    hospitalName: request.hospitalName,
    hospitalArea: request.hospitalArea,
    hospitalVerified: request.hospitalVerified,
    bloodGroup: request.bloodGroup,
    component: request.component,
    units: request.units,
    unitsReceived: request.unitsReceived,
    urgency: request.urgency as MatchUrgency,
    status: request.status,
    neededBy: request.neededBy,
    deliveryDate: request.deliveryDate,
    distanceKm,
    response,
    respondedAt: respondedAt ? new Date(respondedAt).toISOString() : null,
    open: acceptsResponses(request.status),
  };
}

/**
 * D-01 / FR-DON-13: the Open requests that are compatible with the donor and within the matching
 * distance, whether or not the donor was notified. Only requests of verified hospitals are listed. The
 * hospital's contact person and phone are never part of the donor's view.
 */
export async function listRelevantRequests(donor: DonorProfile): Promise<DonorRequestView[]> {
  const context = await loadMatchingContext();
  const { rows } = await query<ListRow>(
    `SELECT r.id, rr.response, rr.responded_at
       FROM requests r
       JOIN organizations h ON h.id = r.hospital_organization_id
       LEFT JOIN request_responses rr ON rr.request_id = r.id AND rr.donor_id = $1
      WHERE r.status IN ('open', 'partially_fulfilled')
        AND r.needed_by > now()
        AND h.verification_status = 'verified'`,
    [donor.id],
  );
  const views: DonorRequestView[] = [];
  for (const row of rows) {
    const request = await getRequestById(row.id);
    if (!request) continue;
    const distance = relevantDistanceKm({
      request: toMatchRequest(request),
      donor,
      areas: context.areas,
      compatibility: context.compatibility,
      config: context.config,
    });
    if (distance === null) continue;
    views.push(toView(request, distance, row.response, row.responded_at));
  }
  return views.sort((a, b) =>
    compareForDonor(
      { urgency: a.urgency, distanceKm: a.distanceKm ?? 0, neededBy: a.neededBy },
      { urgency: b.urgency, distanceKm: b.distanceKm ?? 0, neededBy: b.neededBy },
    ),
  );
}

/**
 * D-02: one request as the donor may see it, or null (shown as "not found"). A donor can open a request
 * that is relevant to them, one they were matched to, or one they already answered (so they can still
 * withdraw or read that it has closed). Anything else does not exist for that donor.
 */
export async function getDonorRequest(donor: DonorProfile, requestId: string): Promise<DonorRequestView | null> {
  const request = await getRequestById(requestId);
  if (!request) return null;
  const context = await loadMatchingContext();

  const own = await query<{ response: ResponseState; responded_at: Date | string }>(
    "SELECT response, responded_at FROM request_responses WHERE request_id = $1 AND donor_id = $2",
    [requestId, donor.id],
  );
  const matched = await query("SELECT 1 FROM request_matches WHERE request_id = $1 AND donor_id = $2", [
    requestId,
    donor.id,
  ]);
  const distance = relevantDistanceKm({
    request: toMatchRequest(request),
    donor,
    areas: context.areas,
    compatibility: context.compatibility,
    config: context.config,
  });
  const response = own.rows[0]?.response ?? null;
  const visible = (distance !== null && request.hospitalVerified && acceptsResponses(request.status)) ||
    matched.rows.length > 0 ||
    response !== null;
  if (!visible) return null;

  // Distance is still shown for a matched or answered request when the donor's area can be placed.
  const shownDistance =
    distance ??
    (donor.area && request.hospitalArea
      ? (await import("./rules")).areaDistanceKm(context.areas, donor.area, request.hospitalArea)
      : null);
  return toView(request, shownDistance, response, own.rows[0]?.responded_at ?? null);
}

// ---------------------------------------------------------------------------
// FR-NOT-01 / FR-NOT-02: responding and withdrawing
// ---------------------------------------------------------------------------

export type RespondResult =
  | { ok: true; response: ResponseState; respondedAt: string; view: DonorRequestView }
  | { ok: false; code: "not_found" | "closed" | "not_allowed" };

/**
 * A donor answers Willing or Declined, or withdraws a Willing answer, while the request is open. Every
 * answer is stored (current state) and logged with its time. A Willing answer or a withdrawal tells the
 * hospital through Module 14; the hospital then sees the donor's details, and only then (FR-DON-12).
 */
export async function respondToRequest(input: {
  donor: DonorProfile;
  requestId: string;
  action: ResponseAction;
  now?: Date;
}): Promise<RespondResult> {
  const now = input.now ?? new Date();
  const view = await getDonorRequest(input.donor, input.requestId);
  if (!view) return { ok: false, code: "not_found" };
  if (!view.open) return { ok: false, code: "closed" };

  const next = nextResponseState(view.response, input.action);
  if (!next) return { ok: false, code: "not_allowed" };

  const changed = await transaction(async (tx) => {
    // The previous answer is part of the WHERE clause so two taps at once cannot both succeed.
    if (view.response === null) {
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO request_responses (request_id, donor_id, response, responded_at)
         VALUES ($1, $2, $3, $4::timestamptz)
         ON CONFLICT (request_id, donor_id) DO NOTHING RETURNING id`,
        [input.requestId, input.donor.id, next, now.toISOString()],
      );
      if (inserted.rows.length === 0) return false;
    } else {
      const updated = await tx.query<{ id: string }>(
        `UPDATE request_responses SET response = $3, responded_at = $4::timestamptz
          WHERE request_id = $1 AND donor_id = $2 AND response = $5 RETURNING id`,
        [input.requestId, input.donor.id, next, now.toISOString(), view.response],
      );
      if (updated.rows.length === 0) return false;
    }
    await tx.query(
      `INSERT INTO request_response_log (request_id, donor_id, response, created_at)
       VALUES ($1, $2, $3, $4::timestamptz)`,
      [input.requestId, input.donor.id, next, now.toISOString()],
    );
    return true;
  });
  if (!changed) return { ok: false, code: "not_allowed" };

  // FR-NOT-02: tell the hospital about a Willing answer or a withdrawal. A declined answer needs no notice.
  if (next === "willing" || next === "withdrawn") {
    try {
      const request = await getRequestById(input.requestId);
      if (request) {
        await notifyHospitalOfResponse(
          toNoticeRequest(request, HOSPITAL_LINK(request.id)),
          [request.hospitalOrganizationId],
          {
            donorName: input.donor.name,
            bloodGroup: input.donor.bloodGroup ?? "",
            area: input.donor.area ?? "",
            phone: next === "willing" ? input.donor.mobile : null,
            response: next,
          },
          `${next}-${now.getTime()}`,
        );
      }
    } catch (error) {
      console.error("[matching] could not notify the hospital", error);
    }
  }

  const updatedView = await getDonorRequest(input.donor, input.requestId);
  return {
    ok: true,
    response: next,
    respondedAt: now.toISOString(),
    view: updatedView ?? { ...view, response: next, respondedAt: now.toISOString() },
  };
}

// ---------------------------------------------------------------------------
// FR-DON-05 / 13.10: the Available toggle
// ---------------------------------------------------------------------------

/** D-01: switches the donor between Available and Not available. Takes effect for the next matching run. */
export async function setAvailability(userId: string, availability: "available" | "not_available"): Promise<boolean> {
  const { rows } = await query<{ id: string }>(
    `UPDATE donors SET availability = $2, updated_at = now()
      WHERE user_id = $1 AND deleted_at IS NULL RETURNING id`,
    [userId, availability],
  );
  return rows.length > 0;
}

/** True when Module 13's tables are present (they always are after migration 012). */
export async function matchingTablesExist(): Promise<boolean> {
  return (await relationExists("request_matches")) && (await relationExists("request_responses"));
}
