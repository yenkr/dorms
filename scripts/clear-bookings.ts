/**
 * Deletes ALL bookings (with their bed assignments and payment records) so
 * the site starts fresh. Users, halls, beds and channel listings are kept.
 *
 *   npx tsx scripts/clear-bookings.ts          # shows what would be deleted
 *   npx tsx scripts/clear-bookings.ts --yes    # deletes
 *
 * Uses DATABASE_URL, so check which database it points at before running.
 */
import { sql } from "drizzle-orm";
import { db, schema } from "../src/db";

async function main() {
  const target = (process.env.DATABASE_URL || "file:local.db").replace(/^(\w+:\/\/[^/?]+).*/, "$1");
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.bookings);
  console.log(`Database: ${target}\nBookings: ${n}`);
  if (!process.argv.includes("--yes")) {
    console.log("Nothing deleted. Re-run with --yes to delete all bookings.");
    return;
  }
  await db.delete(schema.payments);
  await db.delete(schema.bookingBeds);
  await db.delete(schema.bookings);
  console.log(`Deleted ${n} booking(s). Users, halls, beds and channel listings were kept.`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
