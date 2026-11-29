import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  if (process.env.NETLIFY) throw new Error("DATABASE_URL is required for Netlify database migrations.");
  console.log("DATABASE_URL is not set; skipping external database migrations.");
  process.exit(0);
}

const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 8_000 });
const migrationsDirectory = fileURLToPath(new URL("../netlify/database/migrations/", import.meta.url));

try {
  await pool.query(`CREATE TABLE IF NOT EXISTS portal_migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL
  )`);

  const names = (await readdir(migrationsDirectory)).filter((name) => name.endsWith(".sql")).sort();
  for (const name of names) {
    const applied = await pool.query("SELECT name FROM portal_migrations WHERE name = $1", [name]);
    if (applied.rowCount) continue;

    const sql = await readFile(path.join(migrationsDirectory, name), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO portal_migrations (name, applied_at) VALUES ($1, $2)", [name, new Date().toISOString()]);
      await client.query("COMMIT");
      console.log(`Applied database migration ${name}.`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
} finally {
  await pool.end();
}
