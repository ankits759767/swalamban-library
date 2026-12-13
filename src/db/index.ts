import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// Do not connect during build. Runtime routes report a clear error when DATABASE_URL is absent.
const databaseUrl = process.env.DATABASE_URL;
const globalForDb = globalThis as typeof globalThis & { __swalambanPool?: Pool };
export const pool = globalForDb.__swalambanPool ?? new Pool(databaseUrl ? { connectionString: databaseUrl } : {});
if (process.env.NODE_ENV !== "production") globalForDb.__swalambanPool = pool;
export const db = drizzle(pool);
