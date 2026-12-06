import "server-only";

import { query } from "@/lib/db";

/**
 * Feature guard for tables owned by other modules. Member 2 must not create the
 * request tables (Module 10); A-05/A-07 light up only after Member 5's migration.
 */
export async function relationExists(name: string): Promise<boolean> {
  const { rows } = await query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = $1
     ) AS exists`,
    [name],
  );
  return Boolean(rows[0]?.exists);
}
