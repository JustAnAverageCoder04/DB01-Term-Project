/**
 * Member 4 - Module 13 unit tests: compatibility, distance, eligibility of matches, ranking, waves,
 * escalation timing, response transitions, privacy and wording. Pure functions only.
 */
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { DEFAULT_COMPATIBILITY, DEFAULT_MATCHING } from "../../../src/lib/admin/settings.ts";
import {
  acceptsResponses,
  areaDistanceKm,
  compareForDonor,
  daysBetweenDays,
  daysSinceDonation,
  escalationDue,
  findPotentialMatches,
  firstWave,
  hospitalMatchSummary,
  impliesEligibility,
  isCompatible,
  isResponseAction,
  isWithinNotificationInterval,
  matchingDistanceKm,
  nextBatch,
  nextResponseState,
  rankMatches,
  relevantDistanceKm,
  revealsContact,
  scoreMatch,
  triggersMatching,
  unitsStillNeeded,
  type CompatibilityConfig,
  type MatchDonor,
  type MatchRequest,
  type MatchingConfig,
} from "../../../src/lib/matching/rules.ts";

const config: MatchingConfig = {
  criticalDistanceKm: DEFAULT_MATCHING.critical_distance_km,
  urgentDistanceKm: DEFAULT_MATCHING.urgent_distance_km,
  criticalExtensionKm: DEFAULT_MATCHING.critical_distance_extension_km,
  proximityWeight: DEFAULT_MATCHING.proximity_weight,
  recencyWeight: DEFAULT_MATCHING.recency_weight,
  recencyCapDays: DEFAULT_MATCHING.recency_cap_days,
  minimumNotificationIntervalDays: DEFAULT_MATCHING.minimum_notification_interval_days,
  urgentEscalationAfterHours: DEFAULT_MATCHING.urgent_escalation_after_hours,
  urgentEscalationBatch: DEFAULT_MATCHING.urgent_escalation_batch,
  criticalEscalationAfterMinutes: DEFAULT_MATCHING.critical_escalation_after_minutes,
};
const compatibility: CompatibilityConfig = {
  donorToRecipient: DEFAULT_COMPATIBILITY.donor_to_recipient,
  sameGroupComponents: DEFAULT_COMPATIBILITY.same_group_components,
};

// Approximate area centres (degrees). 0.01 degree of latitude is about 1.1 km.
const areas = [
  { name: "Gulshan", lat: 24.92, lng: 67.09 },
  { name: "Near", lat: 24.95, lng: 67.09 }, // about 3.3 km
  { name: "Mid", lat: 25.07, lng: 67.09 }, // about 16.7 km
  { name: "Far", lat: 25.17, lng: 67.09 }, // about 27.8 km
  { name: "TooFar", lat: 25.27, lng: 67.09 }, // about 38.9 km
];
const TODAY = "2026-12-04";

function donor(over: Partial<MatchDonor> = {}): MatchDonor {
  return {
    donorId: "d1",
    userId: "u1",
    bloodGroup: "O-",
    area: "Near",
    availability: "available",
    notifyUrgent: true,
    accountActive: true,
    lastDonationOn: null,
    hasResponded: false,
    ...over,
  };
}
const critical: MatchRequest = { bloodGroup: "O-", component: "Red blood cells", urgency: "Critical", area: "Gulshan" };
const urgent: MatchRequest = { ...critical, urgency: "Urgent" };

function match(request = critical, donors: MatchDonor[] = [donor()], extended = false) {
  return findPotentialMatches({ request, donors, areas, compatibility, config, today: TODAY, extended });
}

describe("13.2 blood-group compatibility (FR-DON-08)", () => {
  test("O- red cells can go to every group", () => {
    for (const group of ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]) {
      assert.equal(isCompatible("O-", group, "Red blood cells", compatibility), true, group);
    }
  });
  test("A+ red cells: A+ and O+, A-, O- donors; never B or AB donors", () => {
    for (const donorGroup of ["A+", "A-", "O+", "O-"]) {
      assert.equal(isCompatible(donorGroup, "A+", "Red blood cells", compatibility), true, donorGroup);
    }
    for (const donorGroup of ["B+", "B-", "AB+", "AB-"]) {
      assert.equal(isCompatible(donorGroup, "A+", "Red blood cells", compatibility), false, donorGroup);
    }
  });
  test("AB+ recipient accepts every red-cell donor", () => {
    for (const group of ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]) {
      assert.equal(isCompatible(group, "AB+", "Red blood cells", compatibility), true, group);
    }
  });
  test("O- recipient accepts only O-", () => {
    assert.equal(isCompatible("O-", "O-", "Red blood cells", compatibility), true);
    assert.equal(isCompatible("O+", "O-", "Red blood cells", compatibility), false);
    assert.equal(isCompatible("A-", "O-", "Red blood cells", compatibility), false);
  });
  test("whole blood follows the table too", () => {
    assert.equal(isCompatible("O+", "A+", "Whole blood", compatibility), true);
    assert.equal(isCompatible("A+", "O+", "Whole blood", compatibility), false);
  });
  test("platelets and plasma need the SAME group", () => {
    assert.equal(isCompatible("A+", "A+", "Platelets", compatibility), true);
    assert.equal(isCompatible("O-", "A+", "Platelets", compatibility), false);
    assert.equal(isCompatible("O-", "A+", "Plasma", compatibility), false);
    assert.equal(isCompatible("AB-", "AB-", "Plasma", compatibility), true);
  });
  test("a missing or unknown donor group is never compatible", () => {
    assert.equal(isCompatible(null, "A+", "Red blood cells", compatibility), false);
    assert.equal(isCompatible(undefined, "A+", "Red blood cells", compatibility), false);
    assert.equal(isCompatible("Z+", "A+", "Red blood cells", compatibility), false);
    assert.equal(isCompatible("", "A+", "Red blood cells", compatibility), false);
  });
  test("an administrator-edited table is honoured", () => {
    const edited: CompatibilityConfig = {
      ...compatibility,
      donorToRecipient: { ...compatibility.donorToRecipient, "O-": ["O-"] },
    };
    assert.equal(isCompatible("O-", "A+", "Red blood cells", edited), false);
    assert.equal(isCompatible("O-", "O-", "Red blood cells", edited), true);
  });
});

describe("13.1 distance (FR-DON-09)", () => {
  test("distance between area centres", () => {
    const km = areaDistanceKm(areas, "Near", "Gulshan");
    assert.ok(km !== null && km > 3 && km < 4, String(km));
    assert.equal(areaDistanceKm(areas, "Gulshan", "Gulshan"), 0);
  });
  test("unknown area -> null", () => {
    assert.equal(areaDistanceKm(areas, "Atlantis", "Gulshan"), null);
    assert.equal(areaDistanceKm(areas, "Near", "Atlantis"), null);
    assert.equal(areaDistanceKm(areas, null, "Gulshan"), null);
  });
  test("30 km for Critical, 15 km for Urgent, +10 km extension for Critical only", () => {
    assert.equal(matchingDistanceKm("Critical", config), 30);
    assert.equal(matchingDistanceKm("Urgent", config), 15);
    assert.equal(matchingDistanceKm("Critical", config, true), 40);
    assert.equal(matchingDistanceKm("Urgent", config, true), 15);
  });
  test("Critical reaches 28 km but Urgent does not", () => {
    assert.equal(match(critical, [donor({ area: "Far" })]).length, 1);
    assert.equal(match(urgent, [donor({ area: "Far" })]).length, 0);
  });
  test("Urgent reaches 3 km but not 16.7 km; Critical reaches 16.7 km", () => {
    assert.equal(match(urgent, [donor({ area: "Near" })]).length, 1);
    assert.equal(match(urgent, [donor({ area: "Mid" })]).length, 0);
    assert.equal(match(critical, [donor({ area: "Mid" })]).length, 1);
  });
  test("beyond 30 km Critical finds nobody until the +10 km extension", () => {
    assert.equal(match(critical, [donor({ area: "TooFar" })]).length, 0);
    assert.equal(match(critical, [donor({ area: "TooFar" })], true).length, 1);
  });
  test("custom distances from A-08 are used", () => {
    const tight = { ...config, criticalDistanceKm: 5 };
    const out = findPotentialMatches({ request: critical, donors: [donor({ area: "Mid" })], areas, compatibility, config: tight, today: TODAY });
    assert.equal(out.length, 0);
  });
});

describe("13.3 who is a potential match (FR-DON-07)", () => {
  test("a compatible, available donor in range matches", () => {
    assert.equal(match().length, 1);
  });
  test("Not available is excluded", () => {
    assert.equal(match(critical, [donor({ availability: "not_available" })]).length, 0);
  });
  test("urgent notices off is excluded", () => {
    assert.equal(match(critical, [donor({ notifyUrgent: false })]).length, 0);
  });
  test("a donor who already responded is excluded", () => {
    assert.equal(match(critical, [donor({ hasResponded: true })]).length, 0);
  });
  test("a suspended or deleted account is excluded", () => {
    assert.equal(match(critical, [donor({ accountActive: false })]).length, 0);
  });
  test("an incompatible group is excluded", () => {
    assert.equal(match(critical, [donor({ bloodGroup: "A+" })]).length, 0);
  });
  test("a donor with no area is excluded", () => {
    assert.equal(match(critical, [donor({ area: "" })]).length, 0);
  });
  test("Planned requests never trigger matching", () => {
    assert.equal(triggersMatching("Planned"), false);
    assert.equal(match({ ...critical, urgency: "Planned" }).length, 0);
  });
  test("Critical and Urgent trigger matching", () => {
    assert.equal(triggersMatching("Critical"), true);
    assert.equal(triggersMatching("Urgent"), true);
  });
});

describe("13.3 minimum interval (FR-DON-10)", () => {
  test("days between dates and days since donation", () => {
    assert.equal(daysBetweenDays("2026-12-01", "2026-12-04"), 3);
    assert.equal(daysSinceDonation("2026-09-05", TODAY), 90);
    assert.equal(daysSinceDonation(null, TODAY), null);
  });
  test("under 90 days: kept as a match but suppressed (not notified)", () => {
    const [m] = match(critical, [donor({ lastDonationOn: "2026-11-04" })]);
    assert.equal(m.suppressed, true);
  });
  test("exactly 90 days: no longer suppressed", () => {
    const [m] = match(critical, [donor({ lastDonationOn: "2026-09-05" })]);
    assert.equal(m.suppressed, false);
  });
  test("never donated: not suppressed", () => {
    assert.equal(isWithinNotificationInterval(null, config), false);
    assert.equal(isWithinNotificationInterval(89, config), true);
    assert.equal(isWithinNotificationInterval(90, config), false);
  });
});

describe("13.4 ranking (FR-DON-10)", () => {
  test("weights are 60% proximity and 40% recency", () => {
    assert.equal(config.proximityWeight, 0.6);
    assert.equal(config.recencyWeight, 0.4);
  });
  test("same area and never donated scores 1", () => {
    const s = scoreMatch({ distanceKm: 0, maxDistanceKm: 30, daysSince: null, config });
    assert.deepEqual(s, { proximity: 1, recency: 1, score: 1 });
  });
  test("at the distance limit and just donated scores 0", () => {
    const s = scoreMatch({ distanceKm: 30, maxDistanceKm: 30, daysSince: 0, config });
    assert.equal(s.score, 0);
  });
  test("half the distance, half the recency cap: 0.6*0.5 + 0.4*0.5 = 0.5", () => {
    const s = scoreMatch({ distanceKm: 15, maxDistanceKm: 30, daysSince: 90, config });
    assert.equal(s.proximity, 0.5);
    assert.equal(s.recency, 0.5);
    assert.equal(s.score, 0.5);
  });
  test("recency caps at 180 days", () => {
    const a = scoreMatch({ distanceKm: 10, maxDistanceKm: 30, daysSince: 180, config });
    const b = scoreMatch({ distanceKm: 10, maxDistanceKm: 30, daysSince: 900, config });
    assert.equal(a.score, b.score);
    assert.equal(a.recency, 1);
  });
  test("weights that do not add to 1 are normalised", () => {
    const s = scoreMatch({ distanceKm: 0, maxDistanceKm: 30, daysSince: null, config: { ...config, proximityWeight: 3, recencyWeight: 1 } });
    assert.equal(s.score, 1);
  });
  test("score is always between 0 and 1", () => {
    for (const distanceKm of [0, 5, 29, 30, 99]) {
      for (const daysSince of [null, 0, 10, 90, 400]) {
        const s = scoreMatch({ distanceKm, maxDistanceKm: 30, daysSince, config }).score;
        assert.ok(s >= 0 && s <= 1, `${distanceKm}/${daysSince}`);
      }
    }
  });
  test("a nearer donor ranks above a farther one with the same history", () => {
    const out = match(critical, [donor({ donorId: "far", area: "Far" }), donor({ donorId: "near", area: "Near" })]);
    assert.deepEqual(out.map((m) => m.donorId), ["near", "far"]);
  });
  test("a long-rested donor ranks above a recently-donated one at the same distance", () => {
    const out = match(critical, [
      donor({ donorId: "recent", lastDonationOn: "2026-10-01" }),
      donor({ donorId: "rested", lastDonationOn: "2026-01-01" }),
    ]);
    assert.equal(out[0].donorId, "rested");
  });
  test("ties break by distance, then donor id (stable)", () => {
    const sorted = rankMatches([
      { donorId: "b", score: 0.5, distanceKm: 4 },
      { donorId: "a", score: 0.5, distanceKm: 4 },
      { donorId: "c", score: 0.5, distanceKm: 2 },
    ]);
    assert.deepEqual(sorted.map((m) => m.donorId), ["c", "a", "b"]);
  });
  test("ranking does not depend on input order", () => {
    const donors = [donor({ donorId: "x", area: "Mid" }), donor({ donorId: "y", area: "Near" }), donor({ donorId: "z", area: "Far" })];
    const one = match(critical, donors).map((m) => m.donorId);
    const two = match(critical, [...donors].reverse()).map((m) => m.donorId);
    assert.deepEqual(one, two);
  });
});

describe("13.5 / 13.11 waves and escalation (FR-NOT-11)", () => {
  const ranked = Array.from({ length: 130 }, (_, i) => ({ donorId: `d${i}`, suppressed: i % 10 === 0 }));
  test("Critical notifies every match that is not suppressed", () => {
    const wave = firstWave("Critical", ranked, config);
    assert.equal(wave.length, ranked.filter((m) => !m.suppressed).length);
    assert.ok(wave.every((m) => !m.suppressed));
  });
  test("Urgent notifies the top 50 first", () => {
    const wave = firstWave("Urgent", ranked, config);
    assert.equal(wave.length, 50);
    assert.ok(wave.every((m) => !m.suppressed));
  });
  test("Planned notifies nobody", () => {
    assert.deepEqual(firstWave("Planned", ranked, config), []);
  });
  test("the next batch is the next 50 who were not told", () => {
    const first = firstWave("Urgent", ranked, config);
    const told = new Set(first.map((m) => m.donorId));
    const second = nextBatch(ranked, told, (m) => m.donorId, config);
    assert.equal(second.length, 50);
    assert.ok(second.every((m) => !told.has(m.donorId) && !m.suppressed));
  });
  test("a short list gives a short next batch", () => {
    const small = ranked.slice(0, 12);
    assert.equal(nextBatch(small, new Set(), (m) => m.donorId, config).length, small.filter((m) => !m.suppressed).length);
  });

  const base = { active: true, willingCount: 0, unitsNeeded: 2, alreadyDone: [] as never[], config };
  const created = new Date("2026-12-04T08:00:00Z");
  const at = (minutes: number) => new Date(created.getTime() + minutes * 60_000);
  test("Critical: nothing before 30 minutes, escalates at 30", () => {
    assert.equal(escalationDue({ ...base, urgency: "Critical", createdAt: created, now: at(29) }), null);
    assert.equal(escalationDue({ ...base, urgency: "Critical", createdAt: created, now: at(30) }), "critical_extended_distance");
  });
  test("Urgent: nothing before 2 hours, escalates at 2 hours", () => {
    assert.equal(escalationDue({ ...base, urgency: "Urgent", createdAt: created, now: at(119) }), null);
    assert.equal(escalationDue({ ...base, urgency: "Urgent", createdAt: created, now: at(120) }), "urgent_next_batch");
  });
  test("no escalation once enough donors are willing", () => {
    assert.equal(escalationDue({ ...base, urgency: "Critical", createdAt: created, now: at(60), willingCount: 2 }), null);
    assert.equal(escalationDue({ ...base, urgency: "Urgent", createdAt: created, now: at(300), willingCount: 3 }), null);
  });
  test("still escalates when fewer are willing than units needed", () => {
    assert.equal(escalationDue({ ...base, urgency: "Critical", createdAt: created, now: at(60), willingCount: 1 }), "critical_extended_distance");
  });
  test("each escalation runs only once", () => {
    assert.equal(escalationDue({ ...base, urgency: "Critical", createdAt: created, now: at(500), alreadyDone: ["critical_extended_distance"] }), null);
    assert.equal(escalationDue({ ...base, urgency: "Urgent", createdAt: created, now: at(500), alreadyDone: ["urgent_next_batch"] }), null);
  });
  test("a closed request never escalates", () => {
    assert.equal(escalationDue({ ...base, urgency: "Critical", createdAt: created, now: at(500), active: false }), null);
  });
  test("Planned never escalates", () => {
    assert.equal(escalationDue({ ...base, urgency: "Planned", createdAt: created, now: at(5000) }), null);
  });
  test("units still needed never goes below zero", () => {
    assert.equal(unitsStillNeeded(4, 1), 3);
    assert.equal(unitsStillNeeded(2, 5), 0);
  });
});

describe("13.6 the donor's list (FR-DON-13)", () => {
  const donorProfile = { area: "Near", bloodGroup: "O-" };
  const rel = (request: typeof critical, d = donorProfile) =>
    relevantDistanceKm({ request, donor: d, areas, compatibility, config });
  test("a compatible request in range is relevant and has a distance", () => {
    const km = rel(critical);
    assert.ok(km !== null && km > 3 && km < 4);
  });
  test("an incompatible request is not relevant", () => {
    assert.equal(rel({ ...critical, bloodGroup: "A+", component: "Platelets" }), null);
  });
  test("an Urgent request beyond 15 km is not relevant", () => {
    assert.equal(rel({ ...urgent }, { area: "Mid", bloodGroup: "O-" }), null);
    assert.notEqual(rel(critical, { area: "Mid", bloodGroup: "O-" }), null);
  });
  test("a donor with no area or group sees nothing", () => {
    assert.equal(rel(critical, { area: "", bloodGroup: "O-" }), null);
    assert.equal(rel(critical, { area: "Near", bloodGroup: null as never }), null);
  });
  test("order: Critical before Urgent, then nearer, then earlier needed-by", () => {
    const a = { urgency: "Urgent" as const, distanceKm: 1, neededBy: "2026-12-05T10:00:00Z" };
    const b = { urgency: "Critical" as const, distanceKm: 9, neededBy: "2026-12-07T10:00:00Z" };
    assert.ok(compareForDonor(b, a) < 0);
    const c = { urgency: "Critical" as const, distanceKm: 2, neededBy: "2026-12-07T10:00:00Z" };
    assert.ok(compareForDonor(c, b) < 0);
    const d = { ...c, neededBy: "2026-12-06T10:00:00Z" };
    assert.ok(compareForDonor(d, c) < 0);
  });
});

describe("13.7 / 13.8 responses (FR-NOT-01)", () => {
  test("actions are willing, declined, withdraw only", () => {
    for (const a of ["willing", "declined", "withdraw"]) assert.equal(isResponseAction(a), true);
    for (const a of ["maybe", "", null, undefined, 3, "WILLING", "withdrawn"]) assert.equal(isResponseAction(a), false);
  });
  test("first response", () => {
    assert.equal(nextResponseState(null, "willing"), "willing");
    assert.equal(nextResponseState(null, "declined"), "declined");
    assert.equal(nextResponseState(null, "withdraw"), null);
  });
  test("from Willing only Withdraw is allowed", () => {
    assert.equal(nextResponseState("willing", "withdraw"), "withdrawn");
    assert.equal(nextResponseState("willing", "willing"), null);
    assert.equal(nextResponseState("willing", "declined"), null);
  });
  test("from Declined a donor may change their mind to Willing", () => {
    assert.equal(nextResponseState("declined", "willing"), "willing");
    assert.equal(nextResponseState("declined", "declined"), null);
    assert.equal(nextResponseState("declined", "withdraw"), null);
  });
  test("from Withdrawn a donor may say Willing or Declined again", () => {
    assert.equal(nextResponseState("withdrawn", "willing"), "willing");
    assert.equal(nextResponseState("withdrawn", "declined"), "declined");
    assert.equal(nextResponseState("withdrawn", "withdraw"), null);
  });
  test("only Open and Partially Fulfilled requests accept responses", () => {
    assert.equal(acceptsResponses("open"), true);
    assert.equal(acceptsResponses("partially_fulfilled"), true);
    for (const s of ["fulfilled", "cancelled", "expired", "", "nonsense"]) assert.equal(acceptsResponses(s), false, s);
  });
});

describe("13.9 privacy (FR-DON-12)", () => {
  test("contact is revealed only for a current Willing response", () => {
    assert.equal(revealsContact("willing"), true);
    for (const r of ["declined", "withdrawn", null, "", "notified"]) assert.equal(revealsContact(r as never), false, String(r));
  });
  test("before a response the hospital gets only a count", () => {
    const summary = hospitalMatchSummary([{ notified: true }, { notified: true }, { notified: false }]);
    assert.deepEqual(summary, { notified: 2 });
    assert.deepEqual(Object.keys(summary), ["notified"]);
  });
  test("the summary of nobody is zero", () => {
    assert.deepEqual(hospitalMatchSummary([]), { notified: 0 });
  });
});

describe("FR-DON-11 wording", () => {
  test("flags text that claims eligibility", () => {
    assert.equal(impliesEligibility("You are eligible to donate"), true);
    assert.equal(impliesEligibility("Medically fit donor"), true);
    assert.equal(impliesEligibility("Approved donor"), true);
    assert.equal(impliesEligibility("Fit to donate today"), true);
  });
  test("accepts the required wording", () => {
    assert.equal(impliesEligibility("Potential match near you"), false);
    assert.equal(impliesEligibility("Eligibility is decided by qualified medical staff"), false);
  });
});
