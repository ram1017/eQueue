import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.js";

export type Db = NodePgDatabase<typeof schema>;

export interface DbHandle {
  db: Db;
  /** One cheap round trip, for health checks. Throws when the database does not answer. */
  ping(): Promise<void>;
  /** Closes every pooled connection. Call on shutdown. */
  close(): Promise<void>;
}

/**
 * Opens a connection pool. At runtime pass `DATABASE_URL` (Neon's pooled URL in staging and production);
 * migrations use `DATABASE_URL_DIRECT` through drizzle-kit instead. The worker on Lambda should pass
 * `maxConnections: 1` or 2.
 */
export function createDb(url: string, options: { maxConnections?: number } = {}): DbHandle {
  const pool = new pg.Pool({ connectionString: url, max: options.maxConnections ?? 10 });
  const db = drizzle({ client: pool, schema });
  return {
    db,
    ping: async () => {
      await pool.query("select 1");
    },
    close: () => pool.end(),
  };
}
