import { Pool } from "pg";

/**
 * The only place in the application that opens a PostgreSQL connection.
 *
 * One pool per process, kept on globalThis so Next.js hot-reload in development
 * does not create a new pool on every edit (which would exhaust the server's
 * connections). In production the module is evaluated once anyway.
 */
const globalForPool = globalThis as unknown as { __bbPool?: Pool };

export const pool =
  globalForPool.__bbPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PGPOOL_MAX ?? 10),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPool.__bbPool = pool;
}

/** Run a query and return its rows. Always parameterised: never build SQL by concatenation. */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query(sql, params as never[]);
  return result.rows as T[];
}

/** Run a query expected to return at most one row. */
export async function one<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Run a statement for its side effect, returning the number of affected rows. */
export async function run(sql: string, params: unknown[] = []): Promise<number> {
  const result = await pool.query(sql, params as never[]);
  return result.rowCount ?? 0;
}

/** Run several statements inside one transaction. */
export async function tx<T>(fn: (client: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const value = await fn(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
