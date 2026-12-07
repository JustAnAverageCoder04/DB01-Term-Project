#!/usr/bin/env node
/**
 * ============================================================================
 *  scripts/db.mjs — the only database helper the project needs.
 * ============================================================================
 *
 *  It does four things, all of them visible in the terminal:
 *
 *    create   creates the database (if it is missing) by connecting to the
 *             "postgres" maintenance database
 *    reset    drops and recreates the public schema — a clean slate
 *    setup    create + reset + apply 01..04 + seed   (the one you normally run)
 *    seed     applies 05_seed.sql on its own
 *    status   prints the tables, their row counts and how many functions,
 *             triggers and views the database currently has
 *
 *  Connection details come from DATABASE_URL (in .env.local or the shell).
 *
 *  Why a script instead of `psql -f`? Because it works the same on Windows,
 *  macOS and Linux without psql on PATH, and because `npm run db:setup`
 *  is one memorable command for the demo.
 * ============================================================================
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/** The files that make up the database, in the order they must run. */
const SCHEMA_FILES = ["01_schema.sql", "02_functions.sql", "03_triggers.sql", "04_views.sql"];
const SEED_FILE = "05_seed.sql";

// ---------------------------------------------------------------------------
// environment
// ---------------------------------------------------------------------------

/**
 * Minimal .env.local reader: KEY=VALUE lines, # comments, optional quotes.
 * Variables already present in the shell win, so
 *   DATABASE_URL=... npm run db:setup
 * still works.
 */
async function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    let text;
    try {
      text = await readFile(path.join(root, file), "utf8");
    } catch {
      continue;
    }
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}

function databaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is not set. Copy .env.example to .env.local and edit it.");
    process.exit(1);
  }
  return url;
}

/** Same connection string, but pointing at the maintenance database. */
function adminUrl(url) {
  const parsed = new URL(url);
  parsed.pathname = "/postgres";
  return parsed.toString();
}

function databaseName(url) {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, "")) || "postgres";
}

async function connect(url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

// ---------------------------------------------------------------------------
// commands
// ---------------------------------------------------------------------------

async function create() {
  const url = databaseUrl();
  const name = databaseName(url);
  const admin = await connect(adminUrl(url));
  try {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (rowCount) {
      console.log(`= database "${name}" already exists`);
      return;
    }
    // the database name cannot be a parameter, so it is quoted as an identifier
    await admin.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
    console.log(`+ created database "${name}"`);
  } finally {
    await admin.end();
  }
}

async function reset() {
  const url = databaseUrl();
  const client = await connect(url);
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
    await client.query("GRANT ALL ON SCHEMA public TO public");
    console.log("- schema public dropped and recreated (empty database)");
  } finally {
    await client.end();
  }
}

/**
 * Apply one .sql file inside a transaction so a failure leaves no half-state.
 * Returns "ok" | "missing" (file not written yet) | "failed".
 */
async function applyFile(client, file) {
  const full = path.join(root, "db", file);
  let sql;
  try {
    sql = await readFile(full, "utf8");
  } catch {
    console.log(`~ ${file} not found yet — skipped`);
    return "missing";
  }
  const started = Date.now();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(`x ${file} failed: ${error.message}`);
    if (error.position) {
      // point at the line that broke, which is what you want when editing SQL
      const upto = sql.slice(0, Number(error.position));
      const line = upto.split(/\r?\n/).length;
      console.error(`  at line ${line}: ${sql.split(/\r?\n/)[line - 1]?.trim()}`);
    }
    process.exitCode = 1;
    return "failed";
  }
  console.log(`+ ${file} applied (${Date.now() - started} ms)`);
  return "ok";
}

async function setup({ withSeed = true } = {}) {
  await create();
  await reset();
  const client = await connect(databaseUrl());
  try {
    for (const file of SCHEMA_FILES) {
      const result = await applyFile(client, file);
      if (result === "failed") return;
    }
    if (withSeed) {
      const result = await applyFile(client, SEED_FILE);
      if (result === "failed") return;
    }
    await status(client);
  } finally {
    await client.end();
  }
}

async function seed() {
  const client = await connect(databaseUrl());
  try {
    await applyFile(client, SEED_FILE);
  } finally {
    await client.end();
  }
}

async function status(clientArg) {
  const client = clientArg ?? (await connect(databaseUrl()));
  try {
    const tables = await client.query(`
      SELECT c.relname AS name, c.reltuples::bigint AS approx_rows
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY c.relname
    `);

    // exact counts are cheap enough on a demo database
    const rows = [];
    for (const table of tables.rows) {
      const { rows: counted } = await client.query(`SELECT count(*)::int AS n FROM "${table.name}"`);
      rows.push({ name: table.name, n: counted[0].n });
    }

    const objects = await client.query(`
      SELECT
        (SELECT count(*) FROM pg_proc p
           JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = 'public')::int                       AS functions,
        (SELECT count(*) FROM pg_trigger
          WHERE NOT tgisinternal)::int                           AS triggers,
        (SELECT count(*) FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind = 'v')::int    AS views
    `);

    console.log("\n  table                    rows");
    console.log("  ----------------------  -----");
    for (const row of rows) {
      console.log(`  ${row.name.padEnd(22)}  ${String(row.n).padStart(5)}`);
    }
    const o = objects.rows[0];
    console.log(`\n  ${rows.length} tables · ${o.functions} functions · ${o.triggers} triggers · ${o.views} views\n`);
  } finally {
    if (!clientArg) await client.end();
  }
}

// ---------------------------------------------------------------------------
// entry point
// ---------------------------------------------------------------------------

await loadEnv();

const command = process.argv[2] ?? "setup";

try {
  switch (command) {
    case "create":
      await create();
      break;
    case "reset":
      await reset();
      break;
    case "setup":
      await setup();
      break;
    case "seed":
      await seed();
      break;
    case "status":
      await status();
      break;
    default:
      console.error(`unknown command "${command}" — use create | reset | setup | seed | status`);
      process.exitCode = 1;
  }
} catch (error) {
  console.error(`\n${error.message}`);
  if (error.code === "ECONNREFUSED") {
    console.error("Is the PostgreSQL service running? (Windows: Services -> postgresql-x64-18)");
  }
  if (error.code === "3D000") {
    console.error('The database does not exist yet — run: npm run db:create');
  }
  process.exitCode = 1;
}
