/**
 * Administrator settings rules (Module 16.5 / A-08).
 *
 * Framework-free and database-free so `tests/member-2/settings.test.ts` can
 * validate the form with plain `node`. The SQL lives in `settings-data.ts`.
 *
 * SRS references:
 *  - FR-ADM-10 / NFR-MAIN-01: administrator-maintained values changeable without code
 *  - A-08: compatibility table, distances, weights, intervals, thresholds, windows,
 *    hold period, escalation timings and the Karachi area list
 *  - FR-MON-01 / A-31: expiry warning windows
 *  - FR-MON-03 / 04: low-stock threshold
 *  - Module 13.2: whole blood / red cells use ABO/Rh; platelets / plasma use the same group
 */

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const BLOOD_COMPONENTS = [
  "Whole blood",
  "Red blood cells",
  "Platelets",
  "Plasma",
] as const;
export type BloodComponent = (typeof BLOOD_COMPONENTS)[number];

export interface MatchingSettings {
  critical_distance_km: number;
  urgent_distance_km: number;
  campaign_notice_distance_km: number;
  proximity_weight: number;
  recency_weight: number;
  recency_cap_days: number;
  minimum_notification_interval_days: number;
  urgent_escalation_after_hours: number;
  urgent_escalation_batch: number;
  critical_escalation_after_minutes: number;
  critical_distance_extension_km: number;
  reservation_hold_hours: number;
}

export interface MonitoringSettings {
  default_low_stock_threshold: number;
  expiry_warning_days: Record<BloodComponent, number>;
  alert_repeat_hours: number;
  evaluation_interval_minutes: number;
}

export interface AreaEntry {
  name_en: string;
  name_ur: string;
  lat: number;
  lng: number;
}

export interface CompatibilitySettings {
  /** donor group -> recipient groups (whole blood and red blood cells). */
  donor_to_recipient: Record<BloodGroup, BloodGroup[]>;
  /** Platelets and plasma only match the same group. */
  same_group_components: BloodComponent[];
}

export interface AdminSettings {
  matching: MatchingSettings;
  monitoring: MonitoringSettings;
  areas: AreaEntry[];
  compatibility: CompatibilitySettings;
}

export const DEFAULT_MATCHING: MatchingSettings = {
  critical_distance_km: 30,
  urgent_distance_km: 15,
  campaign_notice_distance_km: 15,
  proximity_weight: 0.6,
  recency_weight: 0.4,
  recency_cap_days: 180,
  minimum_notification_interval_days: 90,
  urgent_escalation_after_hours: 2,
  urgent_escalation_batch: 50,
  critical_escalation_after_minutes: 30,
  critical_distance_extension_km: 10,
  reservation_hold_hours: 6,
};

export const DEFAULT_MONITORING: MonitoringSettings = {
  default_low_stock_threshold: 5,
  expiry_warning_days: {
    Platelets: 2,
    "Whole blood": 7,
    "Red blood cells": 7,
    Plasma: 30,
  },
  alert_repeat_hours: 24,
  evaluation_interval_minutes: 60,
};

export const DEFAULT_COMPATIBILITY: CompatibilitySettings = {
  donor_to_recipient: {
    "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
    "O+": ["O+", "A+", "B+", "AB+"],
    "A-": ["A-", "A+", "AB-", "AB+"],
    "A+": ["A+", "AB+"],
    "B-": ["B-", "B+", "AB-", "AB+"],
    "B+": ["B+", "AB+"],
    "AB-": ["AB-", "AB+"],
    "AB+": ["AB+"],
  },
  same_group_components: ["Platelets", "Plasma"],
};

export interface SettingsError {
  field: string;
  message: string;
}

type ValidationResult =
  | { ok: true; value: AdminSettings }
  | { ok: false; errors: SettingsError[] };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function numberValue(value: unknown): number {
  const number = typeof value === "number" ? value : Number(String(value ?? "").trim());
  return Number.isFinite(number) ? number : Number.NaN;
}

/** Validate and normalize the whole A-08 form. */
export function validateAdminSettings(input: unknown): ValidationResult {
  const errors: SettingsError[] = [];
  const body = record(input);
  const matching = record(body.matching);
  const monitoring = record(body.monitoring);
  const compatibility = record(body.compatibility);
  const areasInput = body.areas;

  const numberIn = (field: string, value: unknown, min: number, max: number): number => {
    const number = numberValue(value);
    if (!Number.isFinite(number) || number < min || number > max) {
      errors.push({ field, message: "invalid" });
      return Number.NaN;
    }
    return number;
  };
  const textIn = (field: string, value: unknown, maxLength: number): string => {
    const text = typeof value === "string" ? value.trim() : "";
    if (text.length < 1 || text.length > maxLength) {
      errors.push({ field, message: "invalid" });
      return "";
    }
    return text;
  };

  const normalizedMatching: MatchingSettings = {
    critical_distance_km: numberIn("matching.critical_distance_km", matching.critical_distance_km, 1, 100),
    urgent_distance_km: numberIn("matching.urgent_distance_km", matching.urgent_distance_km, 1, 100),
    campaign_notice_distance_km: numberIn(
      "matching.campaign_notice_distance_km",
      matching.campaign_notice_distance_km,
      1,
      100,
    ),
    proximity_weight: numberIn("matching.proximity_weight", matching.proximity_weight, 0, 1),
    recency_weight: numberIn("matching.recency_weight", matching.recency_weight, 0, 1),
    recency_cap_days: numberIn("matching.recency_cap_days", matching.recency_cap_days, 1, 3650),
    minimum_notification_interval_days: numberIn(
      "matching.minimum_notification_interval_days",
      matching.minimum_notification_interval_days,
      0,
      365,
    ),
    urgent_escalation_after_hours: numberIn(
      "matching.urgent_escalation_after_hours",
      matching.urgent_escalation_after_hours,
      0,
      72,
    ),
    urgent_escalation_batch: numberIn(
      "matching.urgent_escalation_batch",
      matching.urgent_escalation_batch,
      1,
      500,
    ),
    critical_escalation_after_minutes: numberIn(
      "matching.critical_escalation_after_minutes",
      matching.critical_escalation_after_minutes,
      1,
      240,
    ),
    critical_distance_extension_km: numberIn(
      "matching.critical_distance_extension_km",
      matching.critical_distance_extension_km,
      0,
      50,
    ),
    reservation_hold_hours: numberIn(
      "matching.reservation_hold_hours",
      matching.reservation_hold_hours,
      1,
      72,
    ),
  };

  // The weights are a percentage split; allow a tiny floating-point tolerance.
  if (
    Number.isFinite(normalizedMatching.proximity_weight) &&
    Number.isFinite(normalizedMatching.recency_weight) &&
    Math.abs(normalizedMatching.proximity_weight + normalizedMatching.recency_weight - 1) > 0.001
  ) {
    errors.push({ field: "matching.weights", message: "sum" });
  }

  const windows = record(monitoring.expiry_warning_days);
  const normalizedWindows = {} as Record<BloodComponent, number>;
  for (const component of BLOOD_COMPONENTS) {
    normalizedWindows[component] = numberIn(
      `monitoring.expiry_warning_days.${component}`,
      windows[component],
      0,
      365,
    );
  }
  const normalizedMonitoring: MonitoringSettings = {
    default_low_stock_threshold: numberIn(
      "monitoring.default_low_stock_threshold",
      monitoring.default_low_stock_threshold,
      0,
      100,
    ),
    expiry_warning_days: normalizedWindows,
    alert_repeat_hours: numberIn("monitoring.alert_repeat_hours", monitoring.alert_repeat_hours, 1, 168),
    evaluation_interval_minutes: numberIn(
      "monitoring.evaluation_interval_minutes",
      monitoring.evaluation_interval_minutes,
      5,
      1440,
    ),
  };

  const normalizedAreas: AreaEntry[] = [];
  if (!Array.isArray(areasInput) || areasInput.length < 1 || areasInput.length > 100) {
    errors.push({ field: "areas", message: "length" });
  } else {
    const seen = new Set<string>();
    areasInput.forEach((value, index) => {
      const area = record(value);
      const nameEn = textIn(`areas.${index}.name_en`, area.name_en, 120);
      const nameUr = textIn(`areas.${index}.name_ur`, area.name_ur, 120);
      const lat = numberIn(`areas.${index}.lat`, area.lat, -90, 90);
      const lng = numberIn(`areas.${index}.lng`, area.lng, -180, 180);
      if (nameEn) {
        const key = nameEn.toLowerCase();
        if (seen.has(key)) errors.push({ field: `areas.${index}.name_en`, message: "duplicate" });
        seen.add(key);
      }
      normalizedAreas.push({ name_en: nameEn, name_ur: nameUr, lat, lng });
    });
  }

  const matrix = record(compatibility.donor_to_recipient);
  const validGroups = new Set<string>(BLOOD_GROUPS);
  const normalizedMatrix = {} as Record<BloodGroup, BloodGroup[]>;
  for (const donor of BLOOD_GROUPS) {
    const recipients = matrix[donor];
    if (!Array.isArray(recipients) || recipients.length === 0) {
      errors.push({ field: `compatibility.${donor}`, message: "required" });
      normalizedMatrix[donor] = [];
      continue;
    }
    const normalized = [...new Set(recipients.map((value) => String(value)))].filter((value) =>
      validGroups.has(value),
    );
    if (normalized.length !== recipients.length || normalized.length === 0) {
      errors.push({ field: `compatibility.${donor}`, message: "invalid" });
    }
    normalizedMatrix[donor] = normalized as BloodGroup[];
  }

  const sameGroupInput = compatibility.same_group_components;
  const sameGroup = Array.isArray(sameGroupInput)
    ? sameGroupInput.map((value) => String(value)).filter((value): value is BloodComponent =>
        (BLOOD_COMPONENTS as readonly string[]).includes(value),
      )
    : [...DEFAULT_COMPATIBILITY.same_group_components];

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      matching: normalizedMatching,
      monitoring: normalizedMonitoring,
      areas: normalizedAreas,
      compatibility: {
        donor_to_recipient: normalizedMatrix,
        same_group_components: sameGroup,
      },
    },
  };
}

/** Used by the data layer when a settings row is missing or malformed. */
export function mergeSettings(stored: {
  matching?: unknown;
  monitoring?: unknown;
  areas?: unknown;
  compatibility?: unknown;
}): AdminSettings {
  const matching = { ...DEFAULT_MATCHING, ...record(stored.matching) } as MatchingSettings;
  const monitoring = { ...DEFAULT_MONITORING, ...record(stored.monitoring) } as MonitoringSettings;
  monitoring.expiry_warning_days = {
    ...DEFAULT_MONITORING.expiry_warning_days,
    ...record(record(stored.monitoring).expiry_warning_days),
  } as Record<BloodComponent, number>;
  const compatibility = record(stored.compatibility);
  return {
    matching,
    monitoring,
    areas: Array.isArray(stored.areas) ? (stored.areas as AreaEntry[]) : [],
    compatibility: {
      donor_to_recipient: {
        ...DEFAULT_COMPATIBILITY.donor_to_recipient,
        ...record(compatibility.donor_to_recipient),
      } as Record<BloodGroup, BloodGroup[]>,
      same_group_components: Array.isArray(compatibility.same_group_components)
        ? (compatibility.same_group_components as BloodComponent[])
        : [...DEFAULT_COMPATIBILITY.same_group_components],
    },
  };
}
