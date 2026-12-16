import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const MIGRATION_ADVISORY_LOCK = 7272741;

const url =
  process.env.LUSEAN_URL?.trim() ||
  process.env.RECLAMANTE_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();

if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

function isSchemaMigrationsConflict(error) {
  const message = error?.message ? String(error.message) : String(error);
  if (error?.constraint === "schema_migrations_pkey") return true;
  if (error?.code === "23505" && /schema_migrations/i.test(message)) return true;
  return /duplicate key value violates unique constraint "schema_migrations_pkey"/i.test(
    message,
  );
}

// Prefer a direct connection: DATABASE_URL may go through a transaction pooler,
// which would keep an advisory lock after this script exits.
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url,
});
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query(`select pg_advisory_lock(${MIGRATION_ADVISORY_LOCK})`);
  await client.query("create schema if not exists sfragaadv");
  await client.query("set search_path to sfragaadv, public");
  await client.query(
    "create table if not exists sfragaadv.schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await client.query("select name from sfragaadv.schema_migrations")).rows.map(
      (r) => r.name,
    ),
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query(
        "insert into sfragaadv.schema_migrations (name) values ($1) on conflict do nothing",
        [file],
      );
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      if (isSchemaMigrationsConflict(error)) {
        console.log(`migrate: already recorded ${file}; skipping`);
        continue;
      }
      throw error;
    }
  }
} finally {
  try {
    await client.query(`select pg_advisory_unlock(${MIGRATION_ADVISORY_LOCK})`);
  } catch {
    /* ignore */
  }
  await client.end();
}
