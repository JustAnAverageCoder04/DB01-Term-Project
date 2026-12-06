/**
 * Module 13 - donor matching rules (pure functions: no database, no Next.js).
 *
 * SRS FR-DON-07..13, FR-NOT-01, FR-NOT-11 and assumptions A-18..A-23, A-40.
 *
 *  - Compatibility: the administrator's table (FR-DON-08, A-20).
 *  - Distance: the Karachi area centres, never a live position (FR-DON-09, A-18, A-21).
 *  - A "potential match" is only a candidate. It is never described as eligible, fit or approved,
 *    because eligibility is decided by qualified medical staff (FR-DON-11, BR-3).
 *  - Ranking: proximity 60% + time since the last recorded donation 40% (FR-DON-10, A-22, A-23).
 */

import { BLOOD_COMPONENTS, BLOOD_GROUPS, type BloodComponent, type BloodGroup } from "../validation";
import { haversineKm, type AreaPoint } from "../donor/rules";

export { BLOOD_COMPONENTS, BLOOD_GROUPS };
export type { AreaPoint, BloodComponent, BloodGroup };

// ---------------------------------------------------------------------------
// Settings (the administrator's A-08 values, passed in so these functions stay pure)
// ---------------------------------------------------------------------------

export interface MatchingConfig {
  criticalDistanceKm: number;
  urgentDistanceKm: number;
  criticalExtensionKm: number;
  proximityWeight: number;
  recencyWeight: number;
  recencyCapDays: number;
  minimumNotificationIntervalDays: number;
  urgentEscalationAfterHours: number;
  urgentEscalationBatch: number;
  criticalEscalationAfterMinutes: number;
}

export interface CompatibilityConfig {
  /** donor group -> the recipient groups that donor can give to (whole blood, red blood cells). */
  donorToRecipient: Record<string, readonly string[]>;
  /** Components that only match the same group (platelets, plasma). */
  sameGroupComponents: readonly string[];
}

export type MatchUrgency = "Critical" | "Urgent" | "Planned";

// ---------------------------------------------------------------------------
// FR-DON-08: blood-group compatibility
// ---------------------------------------------------------------------------

/**
 * True when a donor of `donorGroup` is compatible with a request for `requestGroup` and `component`.
 * Platelets and plasma need the same group; whole blood and red blood cells follow the table.
 */
export function isCompatible(
  donorGroup: string | null | undefined,
  requestGroup: string,
  component: string,
  config: CompatibilityConfig,
): boolean {
  if (!donorGroup || !(BLOOD_GROUPS as readonly string[]).includes(donorGroup)) return false;
  if (config.sameGroupComponents.includes(component)) return donorGroup === requestGroup;
  const recipients = config.donorToRecipient[donorGroup];
  return Array.isArray(recipients) && recipients.includes(requestGroup);
}

// ---------------------------------------------------------------------------
// FR-DON-09: distance between area centres
// ---------------------------------------------------------------------------

/**
 * Kilometres between two named areas, or null when either area is missing or not on the
 * administrator's list (such a donor cannot be placed, so is never matched).
 */
export function areaDistanceKm(
  areas: readonly AreaPoint[],
  from: string | null | undefined,
  to: string | null | undefined,
): number | null {
  if (!from || !to) return null;
  const a = areas.find((area) => area.name === from);
  const b = areas.find((area) => area.name === to);
  if (!a || !b) return null;
  return Math.round(haversineKm(a, b) * 10) / 10;
}

/**
 * The matching distance for a request: 30 km Critical, 15 km Urgent (A-21). `extended` adds the
 * Critical escalation distance (FR-NOT-11). Planned requests are never matched, but the donor's
 * home list (FR-DON-13) still needs a distance, so they use the Urgent distance.
 */
export function matchingDistanceKm(
  urgency: MatchUrgency,
  config: MatchingConfig,
  extended = false,
): number {
  if (urgency === "Critical") {
    return config.criticalDistanceKm + (extended ? config.criticalExtensionKm : 0);
  }
  return config.urgentDistanceKm;
}

// ---------------------------------------------------------------------------
// FR-DON-10: ranking
// ---------------------------------------------------------------------------

export function isIsoDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Whole days from one YYYY-MM-DD date to another (negative if `to` is earlier). */
export function daysBetweenDays(from: string, to: string): number {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

/** Days since the last recorded donation, or null when the donor has none. Never negative. */
export function daysSinceDonation(lastDonationOn: string | null, today: string): number | null {
  if (!lastDonationOn || !isIsoDay(lastDonationOn)) return null;
  return Math.max(0, daysBetweenDays(lastDonationOn, today));
}

/** A-23: a donation more recent than the minimum interval stops the automatic notice (not the response). */
export function isWithinNotificationInterval(daysSince: number | null, config: MatchingConfig): boolean {
  return daysSince !== null && daysSince < config.minimumNotificationIntervalDays;
}

export interface MatchScore {
  /** 0..1, 1 for a donor in the same area as the hospital. */
  proximity: number;
  /** 0..1, 1 for a donor who has never donated or last donated `recencyCapDays` or more ago. */
  recency: number;
  /** 0..1 weighted total, rounded to four decimals. */
  score: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * FR-DON-10 / A-22: score = proximity weight x proximity + recency weight x recency. The two weights
 * are normalised, so a configuration that does not add up exactly to 1 still gives a 0..1 score.
 */
export function scoreMatch(input: {
  distanceKm: number;
  maxDistanceKm: number;
  daysSince: number | null;
  config: MatchingConfig;
}): MatchScore {
  const { distanceKm, maxDistanceKm, daysSince, config } = input;
  const proximity = maxDistanceKm > 0 ? clamp01(1 - distanceKm / maxDistanceKm) : 0;
  const recency = daysSince === null ? 1 : clamp01(daysSince / Math.max(1, config.recencyCapDays));
  const total = config.proximityWeight + config.recencyWeight;
  const wp = total > 0 ? config.proximityWeight / total : 0.6;
  const wr = total > 0 ? config.recencyWeight / total : 0.4;
  const score = Math.round((wp * proximity + wr * recency) * 10_000) / 10_000;
  return {
    proximity: Math.round(proximity * 10_000) / 10_000,
    recency: Math.round(recency * 10_000) / 10_000,
    score,
  };
}

// ---------------------------------------------------------------------------
// FR-DON-07: potential matches
// ---------------------------------------------------------------------------

export interface MatchRequest {
  bloodGroup: string;
  component: string;
  urgency: MatchUrgency;
  /** The requesting hospital's area (A-18). */
  area: string | null;
}

export interface MatchDonor {
  donorId: string;
  userId: string;
  bloodGroup: string | null;
  area: string | null;
  availability: "available" | "not_available";
  notifyUrgent: boolean;
  /** The account is active and not deleted. */
  accountActive: boolean;
  /** YYYY-MM-DD of the most recent recorded donation, if any. */
  lastDonationOn: string | null;
  /** True when the donor already has a response (Willing, Declined or Withdrawn) to this request. */
  hasResponded: boolean;
}

export interface PotentialMatch {
  donorId: string;
  userId: string;
  distanceKm: number;
  proximity: number;
  recency: number;
  score: number;
  /** True when a recent donation means no automatic notice (the donor can still respond). */
  suppressed: boolean;
}

/** FR-DON-07: only Critical and Urgent requests trigger matching; Planned never does. */
export function triggersMatching(urgency: MatchUrgency): boolean {
  return urgency === "Critical" || urgency === "Urgent";
}

/**
 * FR-DON-07: the potential matches for a request, best first. A potential match is a registered donor
 * who is Available, has a compatible group, lives within the matching distance, has not turned off
 * urgent-request notices and has not already responded. Ties on score go to the nearer donor, then to
 * the donor id so the order is always the same.
 */
export function findPotentialMatches(input: {
  request: MatchRequest;
  donors: readonly MatchDonor[];
  areas: readonly AreaPoint[];
  compatibility: CompatibilityConfig;
  config: MatchingConfig;
  today: string;
  /** Add the Critical escalation distance (FR-NOT-11). */
  extended?: boolean;
}): PotentialMatch[] {
  const { request, donors, areas, compatibility, config, today } = input;
  if (!triggersMatching(request.urgency)) return [];
  const maxKm = matchingDistanceKm(request.urgency, config, input.extended === true);

  const found: PotentialMatch[] = [];
  for (const donor of donors) {
    if (!donor.accountActive || donor.availability !== "available") continue;
    if (!donor.notifyUrgent || donor.hasResponded) continue;
    if (!isCompatible(donor.bloodGroup, request.bloodGroup, request.component, compatibility)) continue;
    const distanceKm = areaDistanceKm(areas, donor.area, request.area);
    if (distanceKm === null || distanceKm > maxKm) continue;
    const daysSince = daysSinceDonation(donor.lastDonationOn, today);
    const score = scoreMatch({ distanceKm, maxDistanceKm: maxKm, daysSince, config });
    found.push({
      donorId: donor.donorId,
      userId: donor.userId,
      distanceKm,
      ...score,
      suppressed: isWithinNotificationInterval(daysSince, config),
    });
  }
  return rankMatches(found);
}

/** Best score first; ties go to the nearer donor, then to the donor id (a stable order). */
export function rankMatches<T extends { score: number; distanceKm: number; donorId: string }>(matches: T[]): T[] {
  return [...matches].sort(
    (a, b) => b.score - a.score || a.distanceKm - b.distanceKm || a.donorId.localeCompare(b.donorId),
  );
}

// ---------------------------------------------------------------------------
// FR-DON-13: the requests a donor sees on the home screen
// ---------------------------------------------------------------------------

/**
 * A request is relevant to a donor when it is compatible and within the matching distance. The donor
 * does not have to be Available, have notices on, or have been notified: they may respond from the list
 * either way (FR-DON-13). Returns the distance, or null when the request is not relevant.
 */
export function relevantDistanceKm(input: {
  request: MatchRequest;
  donor: Pick<MatchDonor, "bloodGroup" | "area">;
  areas: readonly AreaPoint[];
  compatibility: CompatibilityConfig;
  config: MatchingConfig;
  extended?: boolean;
}): number | null {
  const { request, donor, areas, compatibility, config } = input;
  if (!isCompatible(donor.bloodGroup, request.bloodGroup, request.component, compatibility)) return null;
  const distanceKm = areaDistanceKm(areas, donor.area, request.area);
  if (distanceKm === null) return null;
  const maxKm = matchingDistanceKm(request.urgency, config, input.extended === true);
  return distanceKm <= maxKm ? distanceKm : null;
}

const URGENCY_ORDER: Record<MatchUrgency, number> = { Critical: 0, Urgent: 1, Planned: 2 };

/** Most urgent first, then the nearest hospital, then the one needed soonest. */
export function compareForDonor(
  a: { urgency: MatchUrgency; distanceKm: number; neededBy: string },
  b: { urgency: MatchUrgency; distanceKm: number; neededBy: string },
): number {
  return (
    URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] ||
    a.distanceKm - b.distanceKm ||
    new Date(a.neededBy).getTime() - new Date(b.neededBy).getTime()
  );
}

// ---------------------------------------------------------------------------
// FR-NOT-11: who is notified, and when the next wave goes out
// ---------------------------------------------------------------------------

/**
 * The first wave. Critical: every potential match that is not held back by the minimum interval.
 * Urgent: the highest-ranked `urgentEscalationBatch` of them (the first 50).
 */
export function firstWave<T extends { suppressed: boolean }>(
  urgency: MatchUrgency,
  ranked: readonly T[],
  config: MatchingConfig,
): T[] {
  const notifiable = ranked.filter((match) => !match.suppressed);
  if (urgency === "Urgent") return notifiable.slice(0, Math.max(0, config.urgentEscalationBatch));
  if (urgency === "Critical") return notifiable;
  return [];
}

/** The next `urgentEscalationBatch` donors who have not been notified yet, best first. */
export function nextBatch<T extends { suppressed: boolean }>(
  ranked: readonly T[],
  alreadyNotified: ReadonlySet<string>,
  idOf: (item: T) => string,
  config: MatchingConfig,
): T[] {
  return ranked
    .filter((match) => !match.suppressed && !alreadyNotified.has(idOf(match)))
    .slice(0, Math.max(0, config.urgentEscalationBatch));
}

/** Units still needed: what was requested less what has already been received. */
export function unitsStillNeeded(units: number, unitsReceived: number): number {
  return Math.max(0, units - unitsReceived);
}

export type EscalationKind = "urgent_next_batch" | "critical_extended_distance";

/**
 * FR-NOT-11: the escalation due for a request, or null. Urgent: still open after 2 hours with fewer
 * willing donors than units needed. Critical: still unmet after 30 minutes. Each kind runs once.
 */
export function escalationDue(input: {
  urgency: MatchUrgency;
  active: boolean;
  createdAt: Date | string;
  willingCount: number;
  unitsNeeded: number;
  alreadyDone: readonly EscalationKind[];
  config: MatchingConfig;
  now: Date;
}): EscalationKind | null {
  const { urgency, active, willingCount, unitsNeeded, alreadyDone, config, now } = input;
  if (!active || !triggersMatching(urgency)) return null;
  if (willingCount >= unitsNeeded) return null;
  const created = typeof input.createdAt === "string" ? new Date(input.createdAt) : input.createdAt;
  const ageMinutes = (now.getTime() - created.getTime()) / 60_000;
  if (urgency === "Urgent") {
    if (alreadyDone.includes("urgent_next_batch")) return null;
    return ageMinutes >= config.urgentEscalationAfterHours * 60 ? "urgent_next_batch" : null;
  }
  if (alreadyDone.includes("critical_extended_distance")) return null;
  return ageMinutes >= config.criticalEscalationAfterMinutes ? "critical_extended_distance" : null;
}

// ---------------------------------------------------------------------------
// FR-NOT-01: responses
// ---------------------------------------------------------------------------

export const RESPONSE_ACTIONS = ["willing", "declined", "withdraw"] as const;
export type ResponseAction = (typeof RESPONSE_ACTIONS)[number];

export const RESPONSE_STATES = ["willing", "declined", "withdrawn"] as const;
export type ResponseState = (typeof RESPONSE_STATES)[number];

export function isResponseAction(value: unknown): value is ResponseAction {
  return typeof value === "string" && (RESPONSE_ACTIONS as readonly string[]).includes(value);
}

/**
 * The state a donor ends in after an action, or null when the action is not allowed:
 *  - Willing is allowed at the start, after Declined and after Withdrawn (a donor can change their mind);
 *  - Declined is allowed at the start and after Withdrawn;
 *  - Withdraw is allowed only from Willing (FR-NOT-01).
 * Repeating the same response is not allowed, so nothing is time-stamped twice.
 */
export function nextResponseState(current: ResponseState | null, action: ResponseAction): ResponseState | null {
  if (action === "withdraw") return current === "willing" ? "withdrawn" : null;
  if (action === "willing") return current === "willing" ? null : "willing";
  return current === null || current === "withdrawn" ? "declined" : null;
}

/** A request accepts responses only while it is Open or Partially Fulfilled (FR-NOT-01). */
export function acceptsResponses(status: string): boolean {
  return status === "open" || status === "partially_fulfilled";
}

// ---------------------------------------------------------------------------
// FR-DON-12: who may see a donor's details
// ---------------------------------------------------------------------------

/** Contact details are revealed only while the donor's current response is Willing. */
export function revealsContact(response: ResponseState | string | null): boolean {
  return response === "willing";
}

/** The most the hospital sees before a donor responds: only a count of the donors who were notified. */
export function hospitalMatchSummary(rows: readonly { notified: boolean }[]): { notified: number } {
  return { notified: rows.filter((row) => row.notified).length };
}

/** The wording of FR-DON-11: matches are "potential matches", never "eligible". */
export const FORBIDDEN_ELIGIBILITY_WORDS = ["eligible", "fit to donate", "approved donor", "medically fit"] as const;

/** True when a piece of text implies medical eligibility, which no screen or message may do. */
export function impliesEligibility(text: string): boolean {
  const lower = text.toLowerCase();
  return FORBIDDEN_ELIGIBILITY_WORDS.some((word) => lower.includes(word));
}
