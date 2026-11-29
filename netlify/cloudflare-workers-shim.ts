import { Pool } from "pg";
import { createPostgresD1Adapter } from "./postgres-d1-adapter";

// Netlify uses Neon Postgres through DATABASE_URL. The small adapter preserves
// the D1-shaped query API used by the current route handlers during migration.
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, max: 2, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 8_000 })
  : null;

export const env = {
  DB: pool ? createPostgresD1Adapter(pool) : undefined,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_ACCESS_CODE: process.env.ADMIN_ACCESS_CODE,
  KOFI_VERIFICATION_TOKEN: process.env.KOFI_VERIFICATION_TOKEN,
};
