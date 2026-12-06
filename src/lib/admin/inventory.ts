/**
 * Consolidated administrator inventory rules (Module 15 / A-01).
 *
 * Framework-free and database-free so `tests/member-2/inventory.test.ts` can
 * exercise the totals with plain `node`. The SQL lives in `inventory-data.ts`.
 *
 * SRS references:
 *  - FR-ADM-06: consolidated inventory across verified blood banks
 *  - FR-INV-08: only approved, unexpired, unreserved stock counts as available
 *  - FR-MON-01: expiry warning windows (platelets 2 d, whole blood / red cells 7 d, plasma 30 d)
 *  - 15.4: expiring and low-stock indicators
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

const GROUP_ORDER: readonly BloodGroup[] = BLOOD_GROUPS;
const COMPONENT_ORDER: readonly BloodComponent[] = BLOOD_COMPONENTS;

/** One approved batch of a verified bank, already reduced by active reservations. */
export interface InventoryRow {
  bankId: string;
  bankName: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  /** Units a hospital may rely on now (never negative). */
  available: number;
  expiresAt: string;
  updatedAt: string;
}

export interface ConsolidatedInventoryRow {
  bloodGroup: BloodGroup;
  component: BloodComponent;
  available: number;
  expiring: number;
  banks: { id: string; name: string }[];
  lastUpdated: string | null;
  lowStock: boolean;
}

export interface BankInventorySummary {
  id: string;
  name: string;
  available: number;
  expiring: number;
  lastUpdated: string | null;
}

export interface InventoryOptions {
  warningDays: Partial<Record<BloodComponent, number>>;
  lowStockThreshold: number;
  now?: Date;
}

const DAY_MS = 86_400_000;

function defaultWarningDays(component: BloodComponent): number {
  if (component === "Platelets") return 2;
  if (component === "Plasma") return 30;
  return 7;
}

function isExpiringSoon(expiresAt: string, component: BloodComponent, options: InventoryOptions): boolean {
  const expires = Date.parse(expiresAt);
  if (!Number.isFinite(expires)) return false;
  const now = (options.now ?? new Date()).getTime();
  if (expires <= now) return false;
  const days = options.warningDays[component];
  const windowDays = typeof days === "number" && Number.isFinite(days) && days >= 0
    ? days
    : defaultWarningDays(component);
  return expires - now <= windowDays * DAY_MS;
}

function laterOf(a: string | null, b: string): string {
  if (!a) return b;
  return Date.parse(b) > Date.parse(a) ? b : a;
}

/** 15.1 / 15.2: one row per blood group + component across every verified bank. */
export function aggregateInventory(
  rows: readonly InventoryRow[],
  options: InventoryOptions,
): ConsolidatedInventoryRow[] {
  const totals = new Map<
    string,
    {
      bloodGroup: BloodGroup;
      component: BloodComponent;
      available: number;
      expiring: number;
      banks: Map<string, string>;
      lastUpdated: string | null;
    }
  >();

  for (const row of rows) {
    if (!Number.isFinite(row.available) || row.available <= 0) continue;
    const key = `${row.bloodGroup}|${row.component}`;
    let total = totals.get(key);
    if (!total) {
      total = {
        bloodGroup: row.bloodGroup,
        component: row.component,
        available: 0,
        expiring: 0,
        banks: new Map(),
        lastUpdated: null,
      };
      totals.set(key, total);
    }
    total.available += row.available;
    if (isExpiringSoon(row.expiresAt, row.component, options)) {
      total.expiring += row.available;
    }
    total.banks.set(row.bankId, row.bankName);
    total.lastUpdated = laterOf(total.lastUpdated, row.updatedAt);
  }

  return [...totals.values()]
    .map((total) => ({
      bloodGroup: total.bloodGroup,
      component: total.component,
      available: total.available,
      expiring: total.expiring,
      banks: [...total.banks.entries()]
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      lastUpdated: total.lastUpdated,
      lowStock: total.available <= options.lowStockThreshold,
    }))
    .sort((a, b) => {
      const group = GROUP_ORDER.indexOf(a.bloodGroup) - GROUP_ORDER.indexOf(b.bloodGroup);
      return group !== 0
        ? group
        : COMPONENT_ORDER.indexOf(a.component) - COMPONENT_ORDER.indexOf(b.component);
    });
}

/** 15.3: one summary per verified bank for the drill-down list. */
export function summarizeBanks(
  rows: readonly InventoryRow[],
  options: InventoryOptions,
): BankInventorySummary[] {
  const banks = new Map<string, BankInventorySummary>();

  for (const row of rows) {
    if (!Number.isFinite(row.available) || row.available <= 0) continue;
    let bank = banks.get(row.bankId);
    if (!bank) {
      bank = {
        id: row.bankId,
        name: row.bankName,
        available: 0,
        expiring: 0,
        lastUpdated: null,
      };
      banks.set(row.bankId, bank);
    }
    bank.available += row.available;
    if (isExpiringSoon(row.expiresAt, row.component, options)) {
      bank.expiring += row.available;
    }
    bank.lastUpdated = laterOf(bank.lastUpdated, row.updatedAt);
  }

  return [...banks.values()].sort((a, b) => b.available - a.available || a.name.localeCompare(b.name));
}

/** 15.4: at or below the configured default threshold. */
export function isLowStock(available: number, threshold: number): boolean {
  return Number.isFinite(available) && available <= threshold;
}
