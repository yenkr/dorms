import "server-only";
import { and, asc, eq, gt, inArray, lt, ne, or } from "drizzle-orm";
import { site } from "@/config/site";
import { db, schema } from "@/db";
import { addDays, eachNight } from "./dates";

const { bookings, bookingBeds, beds, halls } = schema;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type DbLike = typeof db | Tx;

/** Bookings that hold beds: not cancelled, and not an expired unpaid hold. */
export function holdsBeds() {
  const cutoff = new Date(Date.now() - site.pendingHoldMinutes * 60_000);
  return and(
    ne(bookings.status, "CANCELLED"),
    or(ne(bookings.status, "PENDING"), gt(bookings.createdAt, cutoff)),
  );
}

/** Overlap of [checkIn, checkOut) with each booking's [checkIn, checkOut). */
function overlaps(checkIn: string, checkOut: string) {
  return and(lt(bookings.checkIn, checkOut), gt(bookings.checkOut, checkIn));
}

export async function getOccupiedBedIds(q: DbLike, checkIn: string, checkOut: string, excludeBookingId?: string) {
  const rows = await q
    .select({ bedId: bookingBeds.bedId })
    .from(bookingBeds)
    .innerJoin(bookings, eq(bookings.id, bookingBeds.bookingId))
    .where(
      and(
        overlaps(checkIn, checkOut),
        holdsBeds(),
        excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
      ),
    );
  return new Set(rows.map((r) => r.bedId));
}

export type BedInfo = { id: string; label: string; bunk: number | null; tier: "LOWER" | "UPPER" | "DOUBLE" | null; free: boolean };

export type HallAvailability = {
  id: string;
  name: string;
  description: string;
  kind: "DORM" | "ROOM";
  maxGuests: number | null;
  bedPrice: number;
  hallPrice: number;
  totalBeds: number;
  freeBeds: number;
  freeBedIds: string[];
  beds: BedInfo[];
  wholeHallAvailable: boolean;
};

export async function getAvailability(q: DbLike, checkIn: string, checkOut: string, excludeBookingId?: string) {
  const [hallRows, bedRows, occupied] = await Promise.all([
    q.select().from(halls).orderBy(asc(halls.sortOrder)),
    q.select().from(beds).where(eq(beds.active, true)).orderBy(asc(beds.sortOrder)),
    getOccupiedBedIds(q, checkIn, checkOut, excludeBookingId),
  ]);
  const result: HallAvailability[] = hallRows.map((h) => {
    const hallBeds: BedInfo[] = bedRows
      .filter((b) => b.hallId === h.id)
      .map((b) => ({ id: b.id, label: b.label, bunk: b.bunk, tier: b.tier, free: !occupied.has(b.id) }));
    const free = hallBeds.filter((b) => b.free);
    return {
      id: h.id,
      name: h.name,
      description: h.description,
      kind: h.kind,
      maxGuests: h.maxGuests,
      bedPrice: h.bedPrice,
      hallPrice: h.hallPrice,
      totalBeds: hallBeds.length,
      freeBeds: free.length,
      freeBedIds: free.map((b) => b.id),
      beds: hallBeds,
      wholeHallAvailable: hallBeds.length > 0 && free.length === hallBeds.length,
    };
  });
  // Bed totals count shared dorm beds only; private rooms are sold as a whole.
  const dorm = result.filter((h) => h.kind === "DORM");
  return {
    halls: result,
    totalBeds: dorm.reduce((s, h) => s + h.totalBeds, 0),
    freeBeds: dorm.reduce((s, h) => s + h.freeBeds, 0),
  };
}

/**
 * Pick `count` free beds in one hall, bunk by bunk:
 * - pairs of the group take a whole bunk (lower + upper) rather than two lower beds;
 * - a single guest first takes the free half of a bunk that is already half-occupied,
 *   so no new bunk is opened while upper beds sit empty above booked lower beds.
 */
function pickInHall(h: HallAvailability, count: number): string[] {
  const byBunk = new Map<number, BedInfo[]>();
  const loose: BedInfo[] = [];
  for (const b of h.beds) {
    if (b.bunk == null) loose.push(b);
    else byBunk.set(b.bunk, [...(byBunk.get(b.bunk) ?? []), b]);
  }
  const lowerFirst = (list: BedInfo[]) => [...list].sort((a, b) => (a.tier === "LOWER" ? -1 : 0) - (b.tier === "LOWER" ? -1 : 0));
  const fullBunks: BedInfo[][] = []; // both beds free
  const halfBunks: BedInfo[] = []; // partner already taken
  for (const bunkBeds of [...byBunk.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v)) {
    const free = bunkBeds.filter((b) => b.free);
    if (free.length === bunkBeds.length && free.length > 1) fullBunks.push(lowerFirst(free));
    else halfBunks.push(...free);
  }
  const picked: string[] = [];
  const take = (b: BedInfo) => picked.length < count && picked.push(b.id);
  // Whole bunks for each pair in the group.
  while (count - picked.length >= 2 && fullBunks.length) fullBunks.shift()!.forEach(take);
  // A leftover single: an empty half above/below someone, else the lower bed of a fresh bunk.
  for (const b of halfBunks) take(b);
  for (const bunk of fullBunks) bunk.forEach(take);
  for (const b of loose.filter((x) => x.free)) take(b);
  return picked.slice(0, count);
}

/**
 * Pick beds for a dorm booking. Halls are filled in their configured order
 * (see src/config/site.ts): the group goes into the first hall with room for
 * all of them; if no single hall fits, it spreads across halls in that order.
 * Private rooms are never used for bed bookings.
 */
export function assignBeds(available: HallAvailability[], count: number): string[] | null {
  const dorms = available.filter((h) => h.kind === "DORM");
  const total = dorms.reduce((s, h) => s + h.freeBeds, 0);
  if (count < 1 || count > total) return null;
  const fit = dorms.find((h) => h.freeBeds >= count);
  if (fit) return pickInHall(fit, count);
  const picked: string[] = [];
  for (const h of dorms) {
    if (picked.length === count) break;
    picked.push(...pickInHall(h, Math.min(h.freeBeds, count - picked.length)));
  }
  return picked;
}

export type GridCell = { bookingId: string; code: string; guestName: string; source: string; status: string } | null;

/** beds × nights matrix for the admin dashboard. */
export async function getOccupancyGrid(from: string, days: number) {
  const to = addDays(from, days);
  const nights = eachNight(from, to);
  const [hallRows, bedRows, rows] = await Promise.all([
    db.select().from(halls).orderBy(asc(halls.sortOrder)),
    db.select().from(beds).orderBy(asc(beds.sortOrder)),
    db
      .select({
        bedId: bookingBeds.bedId,
        bookingId: bookings.id,
        code: bookings.code,
        guestName: bookings.guestName,
        source: bookings.source,
        status: bookings.status,
        checkIn: bookings.checkIn,
        checkOut: bookings.checkOut,
      })
      .from(bookingBeds)
      .innerJoin(bookings, eq(bookings.id, bookingBeds.bookingId))
      .where(and(overlaps(from, to), holdsBeds())),
  ]);
  const cells = new Map<string, GridCell>();
  for (const r of rows) {
    for (const n of eachNight(r.checkIn > from ? r.checkIn : from, r.checkOut < to ? r.checkOut : to)) {
      cells.set(`${r.bedId}|${n}`, { bookingId: r.bookingId, code: r.code, guestName: r.guestName, source: r.source, status: r.status });
    }
  }
  return {
    nights,
    halls: hallRows.map((h) => ({
      ...h,
      beds: bedRows
        .filter((b) => b.hallId === h.id)
        .map((b) => ({ ...b, cells: nights.map((n) => cells.get(`${b.id}|${n}`) ?? null) })),
    })),
  };
}

/** Free beds per night, optionally limited to one hall. Used for channel pushes and iCal export. */
export async function getNightlyFree(from: string, to: string, hallId?: string) {
  const bedRows = await db
    .select({ id: beds.id })
    .from(beds)
    .innerJoin(halls, eq(halls.id, beds.hallId))
    // No hall given = shared dorm beds only (private rooms are sold as a whole).
    .where(and(eq(beds.active, true), hallId ? eq(beds.hallId, hallId) : eq(halls.kind, "DORM")));
  const bedIds = bedRows.map((b) => b.id);
  const nights = eachNight(from, to);
  const free = new Map(nights.map((n) => [n, bedIds.length]));
  if (!bedIds.length) return { totalBeds: 0, free };
  const rows = await db
    .select({ bedId: bookingBeds.bedId, checkIn: bookings.checkIn, checkOut: bookings.checkOut })
    .from(bookingBeds)
    .innerJoin(bookings, eq(bookings.id, bookingBeds.bookingId))
    .where(and(overlaps(from, to), holdsBeds(), inArray(bookingBeds.bedId, bedIds)));
  for (const r of rows) {
    for (const n of eachNight(r.checkIn > from ? r.checkIn : from, r.checkOut < to ? r.checkOut : to)) {
      free.set(n, (free.get(n) ?? 0) - 1);
    }
  }
  return { totalBeds: bedIds.length, free };
}
