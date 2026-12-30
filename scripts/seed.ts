/**
 * Creates/updates halls and beds from src/config/site.ts.
 * Safe to re-run: existing rows are updated, nothing is deleted.
 * Beds removed from the config are marked inactive instead of deleted.
 */
import { eq, notInArray } from "drizzle-orm";
import { halls as hallConfig } from "../src/config/site";
import { db, schema } from "../src/db";

async function main() {
  const keepBedIds: string[] = [];
  for (const [i, h] of hallConfig.entries()) {
    await db
      .insert(schema.halls)
      .values({ id: h.id, name: h.name, description: h.description, bedPrice: h.bedPrice, hallPrice: h.hallPrice, sortOrder: i })
      .onConflictDoUpdate({
        target: schema.halls.id,
        set: { name: h.name, description: h.description, bedPrice: h.bedPrice, hallPrice: h.hallPrice, sortOrder: i },
      });
    const prefix = h.name.charAt(0).toUpperCase();
    for (let n = 1; n <= h.beds; n++) {
      const bedId = `${h.id}-${String(n).padStart(2, "0")}`;
      keepBedIds.push(bedId);
      await db
        .insert(schema.beds)
        .values({ id: bedId, hallId: h.id, label: `${prefix}-${String(n).padStart(2, "0")}`, sortOrder: n })
        .onConflictDoUpdate({ target: schema.beds.id, set: { hallId: h.id, sortOrder: n, active: true } });
    }
  }
  if (keepBedIds.length) {
    await db.update(schema.beds).set({ active: false }).where(notInArray(schema.beds.id, keepBedIds));
  }

  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  for (const email of adminEmails) {
    await db.update(schema.users).set({ role: "ADMIN" }).where(eq(schema.users.email, email));
  }

  const total = hallConfig.reduce((s, h) => s + h.beds, 0);
  console.log(`Seeded ${hallConfig.length} halls, ${total} beds.`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
