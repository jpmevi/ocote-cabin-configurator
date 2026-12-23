import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from './env';
import * as schema from './schema';

const store = globalThis as unknown as { ocoteDb?: NodePgDatabase<typeof schema> };

/** `require` already checks the certificate in this driver. Saying so by its name avoids a warning on every start. */
const verified = (url: string) => url.replace(/([?&]sslmode=)(?:prefer|require|verify-ca)\b/, '$1verify-full');

/** Created on first use, so building the site does not need a database. */
export function db() {
  store.ocoteDb ??= drizzle(new Pool({ connectionString: verified(env().DATABASE_URL), max: 5, idleTimeoutMillis: 20_000 }), { schema });
  return store.ocoteDb;
}
