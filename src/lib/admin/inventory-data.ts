import "server-only";

import { query } from "@/lib/db";
import { loadAdminSettings } from "./settings-data";
import {
  aggregateInventory,
  summarizeBanks,
  type BankInventorySummary,
  type ConsolidatedInventoryRow,
  type InventoryRow,
} from "./inventory";

interface BatchRow {
  bank_id: string;
  bank_name: string;
  blood_group: string;
  component: string;
  units: number | string;
  reserved_units: number | string | null;
  expires_at: Date | string;
  updated_at: Date | string;
}

/** Approved, unexpired, unarchived stock of verified banks, net of active holds. */
const INVENTORY_ROWS = `
  SELECT b.organization_id AS bank_id,
         o.name AS bank_name,
         b.blood_group,
         b.component,
         b.units,
         b.expires_at,
         b.updated_at,
         COALESCE(r.reserved_units, 0) AS reserved_units
    FROM inventory_batches b
    JOIN organizations o ON o.id = b.organization_id
    LEFT JOIN (
      SELECT batch_id, SUM(units) AS reserved_units
        FROM inventory_reservations
       WHERE status = 'active' AND hold_until > now()
       GROUP BY batch_id
    ) r ON r.batch_id = b.id
   WHERE o.type = 'blood_bank'
     AND o.verification_status = 'verified'
     AND b.status = 'approved'
     AND b.archived_at IS NULL
     AND b.expires_at > now()
`;

function toInventoryRow(row: BatchRow): InventoryRow {
  return {
    bankId: row.bank_id,
    bankName: row.bank_name,
    bloodGroup: row.blood_group as InventoryRow["bloodGroup"],
    component: row.component as InventoryRow["component"],
    available: Math.max(Number(row.units) - Number(row.reserved_units ?? 0), 0),
    expiresAt: new Date(row.expires_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export interface ConsolidatedInventory {
  totals: ConsolidatedInventoryRow[];
  banks: BankInventorySummary[];
  lowStockThreshold: number;
  warningDays: Record<string, number>;
  lastUpdated: string | null;
}

/** A-01: one query, aggregated by blood group + component and by bank. */
export async function loadConsolidatedInventory(now: Date = new Date()): Promise<ConsolidatedInventory> {
  const settings = await loadAdminSettings();
  const { rows } = await query<BatchRow>(INVENTORY_ROWS);
  const inventoryRows = rows.map(toInventoryRow);
  const options = {
    warningDays: settings.monitoring.expiry_warning_days,
    lowStockThreshold: settings.monitoring.default_low_stock_threshold,
    now,
  };
  const totals = aggregateInventory(inventoryRows, options);
  const banks = summarizeBanks(inventoryRows, options);
  return {
    totals,
    banks,
    lowStockThreshold: options.lowStockThreshold,
    warningDays: options.warningDays,
    lastUpdated: inventoryRows.reduce<string | null>(
      (latest, row) => (!latest || row.updatedAt > latest ? row.updatedAt : latest),
      null,
    ),
  };
}

export interface BankInventoryRow {
  bloodGroup: string;
  component: string;
  units: number;
  reserved: number;
  available: number;
  status: string;
  expiresAt: string;
}

export interface BankInventory {
  id: string;
  name: string;
  area: string | null;
  address: string;
  phone: string;
  rows: BankInventoryRow[];
  available: number;
  expiring: number;
  lastUpdated: string | null;
}

/** 15.3: one verified bank, read-only. Returns null when it is not a verified bank. */
export async function loadBankInventory(bankId: string): Promise<BankInventory | null> {
  const organization = await query<{
    id: string;
    name: string;
    area: string | null;
    address_karachi: string;
    official_phone: string;
  }>(
    `SELECT id, name, area, address_karachi, official_phone
       FROM organizations
      WHERE id = $1 AND type = 'blood_bank' AND verification_status = 'verified'`,
    [bankId],
  );
  const bank = organization.rows[0];
  if (!bank) return null;

  const settings = await loadAdminSettings();
  const { rows } = await query<BatchRow>(`${INVENTORY_ROWS} AND b.organization_id = $1`, [bankId]);
  const inventoryRows = rows.map(toInventoryRow);
  const warningDays = settings.monitoring.expiry_warning_days;
  const now = new Date();

  const batches = await query<{
    blood_group: string;
    component: string;
    units: number | string;
    reserved: number | string;
    status: string;
    expires_at: Date | string;
  }>(
    `SELECT b.blood_group, b.component, b.units, b.status, b.expires_at,
            COALESCE((
              SELECT SUM(r.units) FROM inventory_reservations r
               WHERE r.batch_id = b.id AND r.status = 'active' AND r.hold_until > now()
            ), 0) AS reserved
       FROM inventory_batches b
      WHERE b.organization_id = $1 AND b.archived_at IS NULL
      ORDER BY b.expires_at ASC`,
    [bankId],
  );

  const batchRows: BankInventoryRow[] = batches.rows.map((row) => {
    const units = Number(row.units);
    const reserved = Number(row.reserved ?? 0);
    return {
      bloodGroup: row.blood_group,
      component: row.component,
      units,
      reserved,
      available: Math.max(units - reserved, 0),
      status: row.status,
      expiresAt: new Date(row.expires_at).toISOString(),
    };
  });

  return {
    id: bank.id,
    name: bank.name,
    area: bank.area,
    address: bank.address_karachi,
    phone: bank.official_phone,
    rows: batchRows,
    available: inventoryRows.reduce((sum, row) => sum + row.available, 0),
    expiring: aggregateInventory(inventoryRows, {
      warningDays,
      lowStockThreshold: settings.monitoring.default_low_stock_threshold,
      now,
    }).reduce((sum, row) => sum + row.expiring, 0),
    lastUpdated: inventoryRows.reduce<string | null>(
      (latest, row) => (!latest || row.updatedAt > latest ? row.updatedAt : latest),
      null,
    ),
  };
}

export interface OversightCount {
  count: number;
  oldest: string | null;
}

export interface Oversight {
  registrations: OversightCount;
  campaigns: OversightCount;
  flags: OversightCount;
  pendingRequests: OversightCount | null;
}

/** 16.6 / FR-ADM-09: what is waiting for an administrator, with the oldest item. */
export async function loadOversight(): Promise<Oversight> {
  const [registrations, campaigns, flags] = await Promise.all([
    query<{ count: string; oldest: string | null }>(
      `SELECT count(*)::text AS count, min(created_at) AS oldest
         FROM organizations WHERE verification_status = 'pending'`,
    ),
    query<{ count: string; oldest: string | null }>(
      `SELECT count(*)::text AS count, min(created_at) AS oldest
         FROM campaigns WHERE status = 'pending_approval'`,
    ),
    query<{ count: string; oldest: string | null }>(
      `SELECT count(*)::text AS count, min(created_at) AS oldest
         FROM flags WHERE status = 'open'`,
    ),
  ]);

  return {
    registrations: {
      count: Number(registrations.rows[0]?.count ?? 0),
      oldest: registrations.rows[0]?.oldest ?? null,
    },
    campaigns: {
      count: Number(campaigns.rows[0]?.count ?? 0),
      oldest: campaigns.rows[0]?.oldest ?? null,
    },
    flags: {
      count: Number(flags.rows[0]?.count ?? 0),
      oldest: flags.rows[0]?.oldest ?? null,
    },
    pendingRequests: null,
  };
}
