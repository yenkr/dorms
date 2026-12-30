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

export type HallAvailability = {
  id: string;
  name: string;
  description: string;
  bedPrice: number;
  hallPrice: number;
  totalBeds: number;
  freeBeds: number;
  freeBedIds: string[];
  wholeHallAvailable: boolean;
};

export async function getAvailability(q: DbLike, checkIn: string, checkOut: string, excludeBookingId?: string) {
  const [hallRows, bedRows, occupied] = await Promise.all([
    q.select().from(halls).orderBy(asc(halls.sortOrder)),
    q.select().from(beds).where(eq(beds.active, true)).orderBy(asc(beds.sortOrder)),
    getOccupiedBedIds(q, checkIn, checkOut, excludeBookingId),
  ]);
  const result: HallAvailability[] = hallRows.map((h) => {
    const hallBeds = bedRows.filter((b) => b.hallId === h.id);
    const free = hallBeds.filter((b) => !occupied.has(b.id));
    return {
      id: h.id,
      name: h.name,
      description: h.description,
      bedPrice: h.bedPrice,
      hallPrice: h.hallPrice,
      totalBeds: hallBeds.length,
      freeBeds: free.length,
      freeBedIds: free.map((b) => b.id),
      wholeHallAvailable: hallBeds.length > 0 && free.length === hallBeds.length,
    };
  });
  return {
    halls: result,
    totalBeds: result.reduce((s, h) => s + h.totalBeds, 0),
    freeBeds: result.reduce((s, h) => s + h.freeBeds, 0),
  };
}

/**
 * Pick beds for a group. Keeps the group in one hall when possible, choosing
 * the tightest fit so fully-free halls stay available for whole-hall bookings.
 * Falls back to spreading across halls, fullest-free hall first.
 */
export function assignBeds(available: HallAvailability[], count: number): string[] | null {
  const total = available.reduce((s, h) => s + h.freeBeds, 0);
  if (count < 1 || count > total) return null;
  const fits = available.filter((h) => h.freeBeds >= count).sort((a, b) => a.freeBeds - b.freeBeds);
  if (fits.length) return fits[0].freeBedIds.slice(0, count);
  const picked: string[] = [];
  for (const h of [...available].sort((a, b) => b.freeBeds - a.freeBeds)) {
    picked.push(...h.freeBedIds.slice(0, count - picked.length));
    if (picked.length === count) break;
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
    .where(and(eq(beds.active, true), hallId ? eq(beds.hallId, hallId) : undefined));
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
