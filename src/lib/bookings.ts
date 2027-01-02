import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { site, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import type { Booking } from "@/db/schema";
import { assignBeds, getAvailability, type DbLike, type HallAvailability } from "./availability";
import { addDays, isValidDate, nightsBetween, todayIST } from "./dates";

const { bookings, bookingBeds, beds } = schema;

export type BookingRequest = {
  /** BEDS: dorm beds (auto-assigned). HALL: a whole dorm hall. ROOM: a private room (Deluxe). */
  type: "BEDS" | "HALL" | "ROOM";
  checkIn: string;
  checkOut: string;
  bedsCount?: number;
  /** Number of people (ROOM: up to the room's maxGuests; HALL: up to its beds). */
  guests?: number;
  hallId?: string;
  /** Admin only: pin these exact beds. */
  bedIds?: string[];
  guestName: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  userId?: string | null;
  source: BookingSource;
  externalRef?: string | null;
  channelListingId?: string | null;
  status?: Booking["status"];
  paymentStatus?: Booking["paymentStatus"];
  notes?: string | null;
  /** Optional GST details, already verified by the caller (see lib/gstVerify). */
  gst?: { gstin: string; name?: string | null; state: string; status: string | null; verified: boolean } | null;
  /** Admin only: override the computed price. */
  amount?: number;
};

export type BookingResult = { ok: true; booking: Booking } | { ok: false; error: string };

export function validateDates(checkIn: string, checkOut: string, opts: { allowPast: boolean }): string | null {
  if (!isValidDate(checkIn) || !isValidDate(checkOut)) return "Please choose valid dates.";
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1) return "Check-out must be after check-in.";
  if (!opts.allowPast) {
    const today = todayIST();
    if (checkIn < today) return "Check-in cannot be in the past.";
    if (checkIn > addDays(today, site.bookingWindowDays)) return `Bookings open up to ${site.bookingWindowDays} days ahead.`;
    if (nights > site.maxNights) return `Online bookings are limited to ${site.maxNights} nights. Please contact us for longer stays.`;
  }
  return null;
}

export function priceFor(halls: HallAvailability[], type: BookingRequest["type"], nights: number, bedIds: string[], hallId?: string) {
  if (type === "HALL" || type === "ROOM") {
    const h = halls.find((x) => x.id === hallId);
    return h ? h.hallPrice * nights : 0;
  }
  const bedHall = new Map<string, number>();
  for (const h of halls) for (const b of h.freeBedIds) bedHall.set(b, h.bedPrice);
  return bedIds.reduce((s, b) => s + (bedHall.get(b) ?? 0), 0) * nights;
}

/** SQLite allows one writer at a time; wait and retry instead of failing when the DB is busy. */
async function withWriteRetry<T>(fn: () => Promise<T>, attempts = 25): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      if (!code.startsWith("SQLITE_BUSY") || i >= attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 30 * (i + 1)));
    }
  }
}

function newCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return "JD" + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Pick beds for a request against current availability. */
async function resolveBeds(q: DbLike, req: BookingRequest, excludeBookingId?: string) {
  const avail = await getAvailability(q, req.checkIn, req.checkOut, excludeBookingId);
  let bedIds: string[] | null = null;
  let hallId = req.hallId;
  let type = req.type;
  let guests = req.guests;

  if (req.bedIds?.length) {
    const free = new Set(avail.halls.flatMap((h) => h.freeBedIds));
    const taken = req.bedIds.filter((b) => !free.has(b));
    if (taken.length) return { error: `These beds are not free for those dates: ${taken.join(", ")}` } as const;
    bedIds = req.bedIds;
    // Picking a private room's bed books the room.
    const room = avail.halls.find((h) => h.kind === "ROOM" && h.beds.some((b) => bedIds!.includes(b.id)));
    if (room) {
      type = "ROOM";
      hallId = room.id;
      bedIds = room.freeBedIds;
    }
  } else if (req.type === "HALL" || req.type === "ROOM") {
    const hall = avail.halls.find((h) => h.id === req.hallId);
    if (!hall) return { error: "Please choose a hall or room." } as const;
    if (!hall.wholeHallAvailable) return { error: `${hall.name} is not available for those dates.` } as const;
    type = hall.kind === "ROOM" ? "ROOM" : "HALL";
    bedIds = hall.freeBedIds;
    const max = hall.kind === "ROOM" ? (hall.maxGuests ?? 2) : hall.totalBeds;
    guests ??= hall.kind === "ROOM" ? 1 : hall.totalBeds;
    if (guests < 1 || guests > max) return { error: `${hall.name} allows up to ${max} guest${max > 1 ? "s" : ""}.` } as const;
  } else {
    const count = req.bedsCount ?? 0;
    if (count < 1) return { error: "Please choose how many beds you need." } as const;
    bedIds = assignBeds(avail.halls, count);
    if (!bedIds) return { error: `Only ${avail.freeBeds} bed(s) are free for those dates.` } as const;
    hallId = undefined;
  }
  if (type === "BEDS") guests = bedIds.length;
  return { bedIds, hallId, type, guests: guests ?? bedIds.length, avail } as const;
}

export async function createBooking(req: BookingRequest, opts: { allowPast?: boolean } = {}): Promise<BookingResult> {
  const dateError = validateDates(req.checkIn, req.checkOut, { allowPast: !!opts.allowPast });
  if (dateError) return { ok: false, error: dateError };
  if (!req.guestName.trim()) return { ok: false, error: "Guest name is required." };

  try {
    return await withWriteRetry(() => db.transaction(async (tx) => {
      const r = await resolveBeds(tx, req);
      if ("error" in r) return { ok: false as const, error: r.error! };
      const nights = nightsBetween(req.checkIn, req.checkOut);
      const amount = req.amount ?? priceFor(r.avail.halls, r.type, nights, r.bedIds, r.hallId);
      const [booking] = await tx
        .insert(bookings)
        .values({
          code: newCode(),
          userId: req.userId ?? null,
          guestName: req.guestName.trim(),
          guestEmail: req.guestEmail?.trim() || null,
          guestPhone: req.guestPhone?.trim() || null,
          type: r.type,
          hallId: r.type === "BEDS" ? null : r.hallId,
          guests: r.guests,
          checkIn: req.checkIn,
          checkOut: req.checkOut,
          bedsCount: r.bedIds.length,
          source: req.source,
          externalRef: req.externalRef ?? null,
          channelListingId: req.channelListingId ?? null,
          status: req.status ?? "CONFIRMED",
          paymentStatus: req.paymentStatus ?? "PAY_AT_PROPERTY",
          amount,
          notes: req.notes?.trim() || null,
          gstin: req.gst?.gstin ?? null,
          gstName: req.gst?.name?.trim() || null,
          gstState: req.gst?.state ?? null,
          gstStatus: req.gst?.status ?? null,
          gstVerified: req.gst?.verified ?? false,
        })
        .returning();
      await tx.insert(bookingBeds).values(r.bedIds.map((bedId) => ({ bookingId: booking.id, bedId })));
      return { ok: true as const, booking };
    }));
  } catch (e) {
    console.error("createBooking failed", e);
    return { ok: false, error: "Could not save the booking. Please try again." };
  }
}

/** Change dates of an existing booking, keeping its beds if they are still free, else reassigning. */
export async function changeBookingDates(bookingId: string, checkIn: string, checkOut: string): Promise<BookingResult> {
  const dateError = validateDates(checkIn, checkOut, { allowPast: true });
  if (dateError) return { ok: false, error: dateError };
  return withWriteRetry(() => db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId));
    if (!b) return { ok: false as const, error: "Booking not found." };
    const current = (await tx.select().from(bookingBeds).where(eq(bookingBeds.bookingId, b.id))).map((x) => x.bedId);
    const base: BookingRequest = { ...b, checkIn, checkOut, hallId: b.hallId ?? undefined, bedsCount: b.bedsCount, source: b.source as BookingSource };
    let r = await resolveBeds(tx, { ...base, bedIds: current }, b.id);
    if ("error" in r) r = await resolveBeds(tx, base, b.id);
    if ("error" in r) return { ok: false as const, error: r.error! };
    await tx.delete(bookingBeds).where(eq(bookingBeds.bookingId, b.id));
    await tx.insert(bookingBeds).values(r.bedIds.map((bedId) => ({ bookingId: b.id, bedId })));
    const [updated] = await tx
      .update(bookings)
      .set({ checkIn, checkOut, bedsCount: r.bedIds.length, updatedAt: new Date() })
      .where(eq(bookings.id, b.id))
      .returning();
    return { ok: true as const, booking: updated };
  }));
}

export async function getBookingBeds(bookingIds: string[]) {
  if (!bookingIds.length) return new Map<string, { id: string; label: string; hallId: string }[]>();
  const rows = await db
    .select({ bookingId: bookingBeds.bookingId, id: beds.id, label: beds.label, hallId: beds.hallId })
    .from(bookingBeds)
    .innerJoin(beds, eq(beds.id, bookingBeds.bedId))
    .where(inArray(bookingBeds.bookingId, bookingIds));
  const map = new Map<string, { id: string; label: string; hallId: string }[]>();
  for (const r of rows) map.set(r.bookingId, [...(map.get(r.bookingId) ?? []), r]);
  for (const list of map.values()) list.sort((a, b) => a.label.localeCompare(b.label));
  return map;
}

/** Refund share under the cancellation policy (see /cancellation-policy). */
export function refundPercent(b: Pick<Booking, "type" | "checkIn">, now = new Date()) {
  const hoursLeft = (Date.parse(`${b.checkIn}T12:00:00+05:30`) - now.getTime()) / 3_600_000;
  // Whole dorm halls need more notice; beds and the Deluxe Room follow the standard tiers.
  if (b.type === "HALL") return hoursLeft >= 7 * 24 ? 100 : hoursLeft >= 72 ? 50 : 0;
  return hoursLeft >= 48 ? 100 : hoursLeft >= 24 ? 50 : 0;
}

export async function cancelBooking(bookingId: string, userId?: string) {
  const where = userId ? and(eq(bookings.id, bookingId), eq(bookings.userId, userId)) : eq(bookings.id, bookingId);
  const [b] = await db.update(bookings).set({ status: "CANCELLED", updatedAt: new Date() }).where(where).returning();
  return b ?? null;
}
