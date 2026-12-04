/**
 * Copies the whole database (every table and number sequence) from the current PostgreSQL
 * database (Neon) to a new PostgreSQL database (Himalayan Host).
 *
 *   TARGET_DATABASE_URL="postgresql://user:password@host:5432/dbname"   (in .env)
 *   npm run db:transfer -- --check     look only: lists what would be copied, changes nothing
 *   npm run db:transfer                create the tables on the new database and copy the data
 *   npm run db:transfer -- --replace   same, but first empties a new database that already has rows
 *
 * The source is SOURCE_DATABASE_URL, or DATABASE_URL when that is not set. The source is only
 * read. The copy runs in one transaction: if anything fails, no data is left half-copied.
 * Uploaded files (the `uploads` folder) are not in the database and must be copied separately.
 */
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const { createHash, randomUUID } = require('crypto');
const { Client } = require('pg');

const SOURCE = process.env.SOURCE_DATABASE_URL || process.env.DATABASE_URL;
const TARGET = process.env.TARGET_DATABASE_URL;
const CHECK_ONLY = process.argv.includes('--check');
const REPLACE = process.argv.includes('--replace');
const BATCH = 200;
// Node gives each address of a host only 250ms to answer before giving up on it, which can be too
// short for a database on another continent.
require('net').setDefaultAutoSelectFamilyAttemptTimeout?.(10_000);
/** Tables of removed features: they may still exist on the old database and are not carried over. */
const RETIRED_TABLES = new Set(['birthday_greetings_sent', 'birthday_optouts']);

const q = (name) => `"${name.replace(/"/g, '""')}"`;
const describe = (url) => {
  const u = new URL(url);
  return `${u.hostname}:${u.port || 5432}${u.pathname}`;
};

function fail(message) {
  throw new Error(message);
}

/** Some network errors carry no message of their own, only a code and a list of attempts. */
function reason(error) {
  const attempts = (error.errors || []).map((e) => e.message);
  return [error.message, error.code, ...attempts].filter(Boolean).join(' | ') || String(error);
}

async function connect(url, label) {
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 30_000, keepAlive: true });
  try {
    await client.connect();
  } catch (error) {
    fail(`Could not connect to the ${label} database (${describe(url)}): ${reason(error)}`);
  }
  return client;
}

async function tables(client) {
  const { rows } = await client.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY 1`,
  );
  return rows.map((r) => r.tablename);
}

async function columns(client, table) {
  const { rows } = await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND is_generated = 'NEVER' ORDER BY ordinal_position`,
    [table],
  );
  return rows.map((r) => r.column_name);
}

async function count(client, table) {
  const { rows } = await client.query(`SELECT COUNT(*)::int AS n FROM ${q(table)}`);
  return rows[0].n;
}

async function tablesWithRows(client) {
  const filled = [];
  for (const table of await tables(client)) if (await count(client, table)) filled.push(table);
  return filled;
}

/**
 * Creates or updates the tables on the new database from prisma/migrations, and records each one in
 * `_prisma_migrations` the way Prisma does, so later migrations continue from here.
 */
async function createSchema(target) {
  console.log('\nCreating tables on the new database...');
  await target.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
  )`);
  const { rows } = await target.query('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL');
  const applied = new Set(rows.map((r) => r.migration_name));
  const folder = path.join(__dirname, '..', 'prisma', 'migrations');
  const names = fs.readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const name of names) {
    if (applied.has(name)) continue;
    const sql = fs.readFileSync(path.join(folder, name, 'migration.sql'), 'utf8');
    await target.query('BEGIN');
    await target.query(sql);
    // A migration may change the search path; the record below belongs in the public schema.
    await target.query('SET search_path TO public');
    await target.query(
      'INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count) VALUES ($1, $2, $3, now(), 1)',
      [randomUUID(), createHash('sha256').update(sql).digest('hex'), name],
    );
    await target.query('COMMIT');
    console.log(`  ${name}`);
  }
}

async function copyTable(source, target, table, cols) {
  // Every value travels as text and the new database converts it back to the column's own type.
  const select = cols.map((c) => `${q(c)}::text AS ${q(c)}`).join(', ');
  await source.query(`DECLARE copy_cursor NO SCROLL CURSOR FOR SELECT ${select} FROM ${q(table)}`);
  let copied = 0;
  for (;;) {
    const { rows } = await source.query(`FETCH ${BATCH} FROM copy_cursor`);
    if (!rows.length) break;
    const values = [];
    const tuples = rows.map((row) => `(${cols.map((c) => `$${values.push(row[c])}`).join(', ')})`);
    await target.query(
      `INSERT INTO ${q(table)} (${cols.map(q).join(', ')}) OVERRIDING SYSTEM VALUE VALUES ${tuples.join(', ')}`,
      values,
    );
    copied += rows.length;
  }
  await source.query('CLOSE copy_cursor');
  return copied;
}

async function main() {
  if (!SOURCE) fail('Set DATABASE_URL (or SOURCE_DATABASE_URL) to the old database.');
  if (!TARGET && !CHECK_ONLY) fail('Set TARGET_DATABASE_URL in .env to the new Himalayan Host database.');
  if (TARGET && !/^postgres(ql)?:\/\//i.test(TARGET)) {
    fail('TARGET_DATABASE_URL must be a PostgreSQL address (postgresql://...). MySQL is not supported.');
  }
  if (TARGET && describe(SOURCE) === describe(TARGET)) fail('The old and new database are the same. Nothing to do.');

  console.log(`From: ${describe(SOURCE)}`);
  console.log(`To:   ${TARGET ? describe(TARGET) : '(TARGET_DATABASE_URL not set)'}`);

  const source = await connect(SOURCE, 'old');
  let target;
  try {
    // One frozen view of the old database, so related rows stay consistent while copying.
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const sourceTables = (await tables(source)).filter((t) => !RETIRED_TABLES.has(t));

    if (CHECK_ONLY) {
      let total = 0;
      for (const table of sourceTables) {
        const n = await count(source, table);
        total += n;
        if (n) console.log(`  ${table}: ${n}`);
      }
      console.log(`\n${sourceTables.length} tables, ${total} rows would be copied.`);
      if (TARGET) {
        target = await connect(TARGET, 'new');
        const filled = await tablesWithRows(target);
        console.log(`New database reachable. ${filled.length ? `It already has rows in ${filled.length} table(s).` : 'It is empty.'}`);
      }
      return;
    }

    target = await connect(TARGET, 'new');
    const filled = await tablesWithRows(target);
    if (filled.length && !REPLACE) {
      fail(
        `The new database already has data (${filled.slice(0, 5).join(', ')}...). Nothing was changed.\n` +
          'Run "npm run db:transfer -- --replace" only if that data may be deleted.',
      );
    }

    await createSchema(target);

    const targetTables = await tables(target);
    const missing = sourceTables.filter((t) => !targetTables.includes(t));
    if (missing.length) fail(`The new database has no table for: ${missing.join(', ')}. Nothing was copied.`);

    const plan = [];
    for (const table of sourceTables) {
      const from = await columns(source, table);
      const to = await columns(target, table);
      const lost = from.filter((c) => !to.includes(c));
      if (lost.length) fail(`Column(s) ${lost.join(', ')} of "${table}" do not exist on the new database. Nothing was copied.`);
      plan.push({ table, cols: from });
    }

    await target.query('BEGIN');

    // Links between tables are removed during the copy (so the order does not matter) and put back
    // afterwards, which also checks that every link points at a row that arrived.
    const { rows: links } = await target.query(
      `SELECT conname, conrelid::regclass::text AS tbl, pg_get_constraintdef(oid) AS def
         FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace`,
    );
    for (const link of links) await target.query(`ALTER TABLE ${link.tbl} DROP CONSTRAINT ${q(link.conname)}`);

    // Rows that the migrations themselves insert would clash with the real ones.
    if (targetTables.length) await target.query(`TRUNCATE ${targetTables.map(q).join(', ')}`);

    console.log('\nCopying data...');
    let total = 0;
    for (const { table, cols } of plan) {
      const copied = await copyTable(source, target, table, cols);
      const expected = await count(source, table);
      const arrived = await count(target, table);
      if (copied !== expected || arrived !== expected) fail(`"${table}": expected ${expected} rows, found ${arrived}.`);
      total += copied;
      if (copied) console.log(`  ${table}: ${copied}`);
    }

    // Continue numbering (booking numbers, receipt numbers) where the old database stopped.
    const { rows: sequences } = await source.query(
      `SELECT sequencename, last_value FROM pg_sequences WHERE schemaname = 'public' AND last_value IS NOT NULL`,
    );
    for (const s of sequences) {
      const { rows } = await target.query('SELECT to_regclass($1) AS found', [`public.${q(s.sequencename)}`]);
      if (rows[0].found) await target.query('SELECT setval($1::regclass, $2::bigint, true)', [`public.${q(s.sequencename)}`, s.last_value]);
    }

    for (const link of links) await target.query(`ALTER TABLE ${link.tbl} ADD CONSTRAINT ${q(link.conname)} ${link.def}`);

    await target.query('COMMIT');
    console.log(`\nDone. ${total} rows from ${plan.length} tables copied and counted.`);
    console.log('Next: copy the "uploads" folder to the new server, then set DATABASE_URL there to the new database.');
  } catch (error) {
    if (target) await target.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await source.query('ROLLBACK').catch(() => {});
    await source.end().catch(() => {});
    if (target) await target.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`\nFAILED: ${reason(error)}`);
  process.exitCode = 1;
});
