/**
 * Creates/updates halls and beds from src/config/site.ts.
 * Safe to re-run: existing rows are updated, nothing is deleted.
 * Beds removed from the config are marked inactive instead of deleted.
 */
import { eq, notInArray } from "drizzle-orm";
import { halls as hallConfig } from "../src/config/site";
import { db, schema } from "../src/db";
import { adminEmails } from "../src/lib/adminEmails";

async function main() {
  const keepBedIds: string[] = [];
  for (const [i, h] of hallConfig.entries()) {
    if (h.kind === "DORM" && h.beds % 2) throw new Error(`${h.name}: dorm bed count must be even (bunk beds come in pairs).`);
    const hallRow = {
      name: h.name,
      description: h.description,
      bedPrice: h.bedPrice,
      hallPrice: h.hallPrice,
      kind: h.kind,
      maxGuests: h.maxGuests ?? null,
      sortOrder: i,
    };
    await db.insert(schema.halls).values({ id: h.id, ...hallRow }).onConflictDoUpdate({ target: schema.halls.id, set: hallRow });
    const prefix = h.name.charAt(0).toUpperCase();
    for (let n = 1; n <= h.beds; n++) {
      const bedId = `${h.id}-${String(n).padStart(2, "0")}`;
      keepBedIds.push(bedId);
      // Dorm beds go in pairs: bed 1 = bunk 1 lower, bed 2 = bunk 1 upper, bed 3 = bunk 2 lower, …
      const bunk = h.kind === "DORM" ? Math.ceil(n / 2) : null;
      const tier = h.kind === "DORM" ? (n % 2 ? "LOWER" : "UPPER") : "DOUBLE";
      const label = h.kind === "DORM" ? `${prefix}${bunk}-${tier === "LOWER" ? "L" : "U"}` : h.beds === 1 ? "Double" : `${prefix}-${n}`;
      const bedRow = { hallId: h.id, label, bunk, tier, sortOrder: n, active: true } as const;
      await db.insert(schema.beds).values({ id: bedId, ...bedRow }).onConflictDoUpdate({ target: schema.beds.id, set: bedRow });
    }
  }
  if (keepBedIds.length) {
    await db.update(schema.beds).set({ active: false }).where(notInArray(schema.beds.id, keepBedIds));
  }

  for (const email of adminEmails()) {
    await db.update(schema.users).set({ role: "ADMIN" }).where(eq(schema.users.email, email));
  }

  const dorm = hallConfig.filter((h) => h.kind === "DORM");
  const rooms = hallConfig.filter((h) => h.kind === "ROOM");
  console.log(`Seeded ${dorm.length} dorm halls (${dorm.reduce((s, h) => s + h.beds, 0)} bunk beds) and ${rooms.length} private room(s).`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
