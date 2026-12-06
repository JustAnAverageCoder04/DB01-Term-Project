import "server-only";

import { query, transaction } from "@/lib/db";
import { mergeSettings, type AdminSettings } from "./settings";

/** Parse a JSONB settings value from either PGlite or `pg`. */
function parse(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

/** All administrator-maintained values, with defaults for missing rows. */
export async function loadAdminSettings(): Promise<AdminSettings> {
  const { rows } = await query<{ key: string; value: unknown }>(
    `SELECT key, value
       FROM settings
      WHERE key IN ('matching', 'monitoring', 'karachi_areas', 'compatibility')`,
  );
  const byKey = new Map(rows.map((row) => [row.key, parse(row.value)]));
  return mergeSettings({
    matching: byKey.get("matching"),
    monitoring: byKey.get("monitoring"),
    areas: byKey.get("karachi_areas"),
    compatibility: byKey.get("compatibility"),
  });
}

/** A-08: write the four settings rows and stamp who changed them. */
export async function saveAdminSettings(
  actorUserId: string,
  settings: AdminSettings,
): Promise<void> {
  const entries: [string, unknown][] = [
    ["matching", settings.matching],
    ["monitoring", settings.monitoring],
    ["karachi_areas", settings.areas],
    ["compatibility", settings.compatibility],
  ];

  await transaction(async (tx) => {
    for (const [key, value] of entries) {
      await tx.query(
        `INSERT INTO settings (key, value, updated_by, updated_at)
         VALUES ($1, $2::jsonb, $3, now())
         ON CONFLICT (key) DO UPDATE
           SET value = EXCLUDED.value,
               updated_by = EXCLUDED.updated_by,
               updated_at = now()`,
        [key, JSON.stringify(value), actorUserId],
      );
    }
  });
}
