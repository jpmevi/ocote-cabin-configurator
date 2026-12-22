import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from './env';
import * as schema from './schema';

const store = globalThis as unknown as { ocoteDb?: NodePgDatabase<typeof schema> };

/** Created on first use, so building the site does not need a database. */
export function db() {
  store.ocoteDb ??= drizzle(new Pool({ connectionString: env().DATABASE_URL, max: 5, idleTimeoutMillis: 20_000 }), { schema });
  return store.ocoteDb;
}
