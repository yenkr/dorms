import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

/** Accept values pasted with quotes, spaces or a "KEY=" prefix. */
function clean(v: string | undefined, key: string) {
  let s = (v ?? "").trim();
  if (s.startsWith(`${key}=`)) s = s.slice(key.length + 1).trim();
  return s.replace(/^["']|["']$/g, "").trim();
}

const url = clean(process.env.DATABASE_URL, "DATABASE_URL");
const authToken = clean(process.env.DATABASE_AUTH_TOKEN, "DATABASE_AUTH_TOKEN") || undefined;

if (process.env.VERCEL) {
  // On Vercel there is no local file system for SQLite: fail with a clear message instead of a bare 500.
  if (!url) {
    throw new Error("DATABASE_URL is not set. Add DATABASE_URL and DATABASE_AUTH_TOKEN (Turso) in Vercel → Settings → Environment Variables, then redeploy.");
  }
  if (!/^(libsql|https|wss?):\/\/[^\s]+$/.test(url)) {
    throw new Error(
      `DATABASE_URL on Vercel is not a valid Turso URL (got ${url.length} characters starting with "${url.slice(0, 4)}…"). ` +
        "It must look like libsql://<db>-<org>.<region>.turso.io with nothing else in the value box.",
    );
  }
  if (!authToken) throw new Error("DATABASE_AUTH_TOKEN is not set in Vercel → Settings → Environment Variables.");
}

const globalForDb = globalThis as unknown as { libsql?: ReturnType<typeof createClient> };

const client =
  globalForDb.libsql ??
  createClient({
    url: url || "file:local.db",
    authToken,
  });
if (process.env.NODE_ENV !== "production") globalForDb.libsql = client;

export const db = drizzle(client, { schema });
export { schema };
