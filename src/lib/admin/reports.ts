/**
 * Administrator report rules (Module 16.1 / 16.2 / A-07).
 *
 * Pure date-range handling so `tests/member-2/reports.test.ts` can check the
 * PKT day boundaries with plain `node`. The SQL lives in `reports-data.ts`.
 */

export const REPORT_TABS = ["requests", "donations", "inventory"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];

export interface ReportRange {
  /** YYYY-MM-DD, Pakistan Standard Time (UTC+5, no daylight saving). */
  from: string;
  to: string;
  /** Inclusive start instant, UTC ISO. */
  fromIso: string;
  /** Exclusive end instant (the day after `to`), UTC ISO. */
  toExclusiveIso: string;
}

const DAY_MS = 86_400_000;
const PKT_OFFSET_MS = 5 * 3_600_000;

function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** The current calendar day in Karachi. */
export function pktToday(now: Date = new Date()): string {
  return new Date(now.getTime() + PKT_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Resolve the A-07 date range. Defaults to the last 30 PKT days ending today.
 * Returns null for an invalid or reversed range.
 */
export function resolveReportRange(
  from: string | undefined,
  to: string | undefined,
  now: Date = new Date(),
): ReportRange | null {
  const toDay = to && isDay(to) ? to : pktToday(now);
  const fromDay = from && isDay(from)
    ? from
    : new Date(Date.parse(`${toDay}T00:00:00Z`) - 29 * DAY_MS).toISOString().slice(0, 10);
  if (fromDay > toDay) return null;

  const exclusiveDay = new Date(Date.parse(`${toDay}T00:00:00Z`) + DAY_MS)
    .toISOString()
    .slice(0, 10);
  return {
    from: fromDay,
    to: toDay,
    fromIso: new Date(`${fromDay}T00:00:00+05:00`).toISOString(),
    toExclusiveIso: new Date(`${exclusiveDay}T00:00:00+05:00`).toISOString(),
  };
}

export function isReportTab(value: unknown): value is ReportTab {
  return typeof value === "string" && (REPORT_TABS as readonly string[]).includes(value);
}
