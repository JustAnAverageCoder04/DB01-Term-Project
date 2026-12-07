# Blood Bank Management System

CS 341 Database Systems term project. A centralised blood-bank OLTP system:
donors give blood at a facility, each donation is screened in the laboratory,
split into components, stored, and issued to a hospital request - with the
business rules enforced by the database (constraints, triggers, procedures).

Documentation:

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) - framework and how it connects to PostgreSQL
- [`docs/SQL-GUIDE.md`](docs/SQL-GUIDE.md) - every table, procedure, trigger and view, mapped to a business rule, with demo commands
- [`docs/WIREFRAMES.md`](docs/WIREFRAMES.md) - screen sketches and navigation

## Requirements

- Node.js 20+ (tested on 26)
- PostgreSQL 18 running on `127.0.0.1:5432`
- npm

## Quick start

```powershell
# 1. configuration - copy once and edit the password
Copy-Item .env.example .env.local

# 2. create the database, apply the schema, load the demo data
npm run db:setup

# 3. start the app
npm run dev            # http://localhost:3000
```

If PowerShell refuses `npm run ...` because "running scripts is disabled", use
`npm.cmd run ...`, or allow local scripts once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run db:setup` | create database -> reset schema -> apply `01`-`04` -> seed -> print counts |
| `npm run db:status` | read-only summary of tables, rows, functions, triggers, views |
| `npm run db:seed` | re-load the demo data only |
| `npm run db:reset` | empty the schema (no seed) |
| `npm run db:verify` | 23 checks that the rules are enforced (rolled back, changes nothing) |
| `npm run dev` | development server on port 3000 |
| `npm run build` | production build |
| `npm run typecheck` | TypeScript check |

## Does it actually enforce the rules?

```powershell
npm.cmd run db:verify
```

This runs 23 assertions — each one tries to break a rule (an underage donation,
a second donation inside 90 days, issuing an expired or quarantined unit, a
sample older than 72 hours, a unit issued twice, staff issuing another bank's
stock, and so on) and checks that the database refuses it. Everything runs inside
one transaction that is rolled back, so it never changes your demo data.

## The database

```
db/01_schema.sql    14 tables, primary/foreign keys, CHECK constraints, indexes
db/02_functions.sql 10 stored procedures (PL/pgSQL)
db/03_triggers.sql  7 triggers
db/04_views.sql     6 views
db/05_seed.sql      demo data covering every business rule
```

Each file can also be run directly:

```powershell
psql -h 127.0.0.1 -U postgres -d bloodbank -f db/01_schema.sql
```

## Demo data

After `npm run db:setup` the database contains 2 blood banks, 5 staff, 8 donors,
7 donations, 9 units, 43 test results, 2 hospitals, 4 patients and 4 requests.
The seed is built so that each rule has a visible example - including a deferred
donor, a quarantined unit, an expired platelet unit, a unit requeued by the
72-hour rule, a transferred unit and a partially fulfilled request.

`docs/SQL-GUIDE.md` section 5 lists the exact queries that show each of these.

## Layout

```
db/                the SQL - schema, routines, views, seed
scripts/db.mjs     the database helper behind the npm db:* commands
src/               the Next.js application
  app/             screens (App Router)
  lib/db.ts        the PostgreSQL pool and query helpers
  lib/queries/     every SQL statement the app runs, one module per area
docs/              architecture, SQL guide, wireframes
```