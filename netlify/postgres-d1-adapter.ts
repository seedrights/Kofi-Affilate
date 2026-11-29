import type { PortalDatabase, PortalPreparedStatement } from "../lib/portal-database";
import type { Pool, QueryResultRow } from "pg";

function postgresStatement(statement: string) {
  let sql = statement.trim().replace(/;$/, "");
  const ignoreConflict = /^INSERT\s+OR\s+IGNORE\s+INTO\s/i.test(sql);
  if (ignoreConflict) sql = sql.replace(/^INSERT\s+OR\s+IGNORE\s+INTO\s/i, "INSERT INTO ");

  // PostgreSQL folds unquoted aliases to lower case; keep the camelCase keys
  // expected by the portal API responses.
  sql = sql.replace(/\bAS\s+([a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*)\b/g, 'AS "$1"');
  let parameterIndex = 0;
  sql = sql.replace(/\?/g, () => `$${++parameterIndex}`);
  if (ignoreConflict) sql += " ON CONFLICT DO NOTHING";
  return sql;
}

export function createPostgresD1Adapter(pool: Pool): PortalDatabase {
  return {
    prepare(statement: string) {
      let values: unknown[] = [];
      const prepared: PortalPreparedStatement = {
        bind(...boundValues) {
          values = boundValues;
          return prepared;
        },
        async first<T>() {
          const result = await pool.query<QueryResultRow>(postgresStatement(statement), values);
          return (result.rows[0] as T | undefined) ?? null;
        },
        async all<T>() {
          const result = await pool.query<QueryResultRow>(postgresStatement(statement), values);
          return { results: result.rows as T[] };
        },
        async run() {
          const result = await pool.query(postgresStatement(statement), values);
          return { meta: { changes: result.rowCount ?? 0 } };
        },
      };
      return prepared;
    },
  };
}
