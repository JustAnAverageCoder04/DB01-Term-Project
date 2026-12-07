# Architecture — how the app is built and how it talks to PostgreSQL

This document is written for two readers: whoever maintains the code, and whoever
writes the report. It answers the question the report must answer in §6:
**which framework, and how does it connect to PostgreSQL?**

---

## 1. The stack

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | **Next.js 15** (App Router) | Pages are React *Server Components*: they run on the server, can `await` a database query directly and send finished HTML. No separate REST server, no client-side data fetching, one process to start. |
| UI | **React 19** + **Tailwind CSS 3.4** | Component model for the screens; Tailwind keeps styling in the markup so there is no separate CSS architecture to explain. |
| Language | **TypeScript 5.9** (strict) | Column names and shapes are typed, so a page cannot mix up `current_status` and `expiration_date_time`. |
| Database driver | **`pg` (node-postgres) 8.23** | The standard PostgreSQL driver for Node. Speaks the wire protocol directly, supports parameterised queries (`$1`, `$2`) and a connection pool. |
| Database | **PostgreSQL 18** | Required by the project brief. Tables, triggers, procedures and views all live in PostgreSQL, not in application code. |
| SQL location | **`db/*.sql`** + **`src/lib/queries/*.ts`** | The schema is plain, reviewable SQL. Every query the app runs is a named function holding its SQL. |

**There is deliberately no ORM** (no Prisma, no Drizzle). The project is graded on the
SQL: DDL with constraints, triggers, stored procedures, and the queries behind each screen. An ORM would generate that SQL invisibly and make §5 and §7 of the report impossible to write honestly.

---

## 2. The path a request takes

```
Browser
  |  HTTP
  v
Next.js (server process, one Node.js instance)
  |- app/<role>/<page>/page.tsx      React Server Component
  |     -> calls a function from src/lib/queries/<area>.ts
  |            -> src/lib/db.ts  -- pool.query(text, params)
  |                   v
  |             PostgreSQL 18  (127.0.0.1:5432, database "bloodbank")
  |
  '- app/<role>/<page>/actions.ts    Server Action (form submit)
        -> same query layer, inside a transaction
```

Three consequences worth stating in the report:

1. **The browser never talks to the database.** Credentials live only in the server
   process; the HTML sent to the browser contains results, not SQL.
2. **A page render can run several queries.** The inventory screen, for example, runs
   the filter query and the summary query in one render.
3. **Writes happen in Server Actions**, ordinary async functions marked `"use server"`.
   They validate, run the INSERT/UPDATE (often through a stored procedure), then
   redirect or revalidate the page.

---

## 3. `src/lib/db.ts` — the only place that opens a connection

```ts
import "server-only";
import { Pool } from "pg";

// one pool per process: Next.js hot-reload must not leak connections
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PGPOOL_MAX ?? 10),
});

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query(sql, params);
  return result.rows as T[];
}

export async function one<T>(sql: string, params: unknown[] = []): Promise<T | null> { ... }

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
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
```

Key points:

- **`server-only`** makes the build fail if this file ever reaches a client component,
  so the driver can never be shipped to the browser.
- **One pool, not one connection per query.** PostgreSQL allows ~100 connections by
  default; a pool of 10 is reused across requests.
- **`$1` placeholders, never string concatenation.** The driver sends values
  separately from the SQL text, which is what prevents SQL injection. Every query in
  `src/lib/queries/` uses parameters for user input.
- **`tx()`** exists because some operations are two statements that must both
  succeed (create a donation, then split it into units). Procedures do this inside
  the database; `tx()` covers the cases that stay in application code.

### Configuration

`.env.local` (not committed):

```
DATABASE_URL=postgresql://postgres:yes@127.0.0.1:5432/bloodbank
PGPOOL_MAX=10
```

`scripts/db.mjs` reads the same file, so the command line and the app always talk to
the same database.

---

## 4. Where the SQL lives

```
db/
  01_schema.sql      tables, keys, CHECK constraints, indexes      (DDL)
  02_functions.sql   stored procedures                             (PL/pgSQL)
  03_triggers.sql    triggers and the functions they call          (PL/pgSQL)
  04_views.sql       views: inventory, eligibility, queues         (DDL)
  05_seed.sql        demo data                                     (DML)

src/lib/queries/
  facility.ts        list facilities, staff by facility
  donor.ts           register, search, history, eligibility
  donation.ts        record a donation, split into units
  unit.ts            inventory, status actions, history, transfers
  testing.ts         lab worklist, record a result
  request.ts         hospital requests, issue
  report.ts          aggregated screens for the admin area
```

Rule: **a page never contains SQL and a query never contains HTML.** The page calls a
function; the function holds the SQL. That is what makes the per-screen SQL table in report §7 a mechanical listing rather than an archaeology exercise.

Each function in `src/lib/queries/` is written so it can be copied into the report:

```ts
/** H-02 - central inventory search: one row per blood group and component. */
export function searchInventory(filter: InventoryFilter) {
  return query<InventoryRow>(`
    SELECT f.facility_name, u.abo_rh, u.product_code,
           count(*) AS units, min(u.expiration_date_time) AS earliest_expiry
    FROM   v_central_inventory u
    JOIN   facility f ON f.facility_id = u.current_facility_id
    WHERE  ($1::text IS NULL OR u.abo_rh = $1)
      AND  ($2::text IS NULL OR u.product_code = $2)
    GROUP  BY f.facility_name, u.abo_rh, u.product_code
    ORDER  BY f.facility_name, u.abo_rh
  `, [filter.aboRh ?? null, filter.productCode ?? null]);
}
```

---

## 5. Why the schema is applied by a script, not by hand

`npm run db:setup` calls `scripts/db.mjs`, which:

1. connects to the `postgres` maintenance database and creates `bloodbank` if missing;
2. drops and recreates the `public` schema (a clean slate);
3. runs `01` -> `04` in order, each inside a transaction;
4. loads `05_seed.sql`;
5. prints every table with its row count, plus the number of functions, triggers and
   views — a one-screen proof that the database is complete.

This gives the team one command that always produces the documented state, and gives
the grader a reproducible setup. The `.sql` files stay runnable on their own
(`psql -f db/01_schema.sql`), which is what the "SQL script to create your database"
submission item asks for.

---

## 6. What runs where — the summary table for the report

| Concern | Implemented in | Report section |
| --- | --- | --- |
| Tables, keys, constraints | `db/01_schema.sql` | §5 |
| Rules needing procedural logic (90-day gap, 72-hour retest, reactive tests, single issue) | `db/02_functions.sql` + `db/03_triggers.sql` | §5 |
| Reporting and search shapes | `db/04_views.sql` | §5, §7 |
| Test data | `db/05_seed.sql` | §5 |
| Screens and navigation | `src/app/**` | §6, §7 |
| Every query behind a screen | `src/lib/queries/**` | §7 |