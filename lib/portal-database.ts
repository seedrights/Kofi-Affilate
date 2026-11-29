export type PortalQueryResult<T> = { results?: T[] };

export interface PortalPreparedStatement {
  bind(...values: unknown[]): PortalPreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<PortalQueryResult<T>>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface PortalDatabase {
  prepare(statement: string): PortalPreparedStatement;
}
