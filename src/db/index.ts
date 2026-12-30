import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// On Vercel there is no local file system for SQLite: fail with a clear message instead of a bare 500.
if (process.env.VERCEL && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Add DATABASE_URL and DATABASE_AUTH_TOKEN (Turso) in Vercel → Settings → Environment Variables, then redeploy.");
}

const globalForDb = globalThis as unknown as { libsql?: ReturnType<typeof createClient> };

const client =
  globalForDb.libsql ??
  createClient({
    url: process.env.DATABASE_URL || "file:local.db",
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  });
if (process.env.NODE_ENV !== "production") globalForDb.libsql = client;

export const db = drizzle(client, { schema });
export { schema };
