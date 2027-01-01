import "server-only";
import { and, eq, ne } from "drizzle-orm";
import { after } from "next/server";
import { sourceLabels, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import type { ChannelListing } from "@/db/schema";
import { assignBeds, getAvailability, getNightlyFree } from "../availability";
import { cancelBooking, changeBookingDates, createBooking } from "../bookings";
import { addDays, todayIST } from "../dates";
import { adapters } from "./adapters";
import { buildCalendar, isBlockOnly, parseCalendar, type IcalEvent } from "./ical";

const { channelListings, syncLogs, bookings } = schema;
const PUSH_DAYS = 180;
const EXPORT_DAYS = 365;

async function log(listing: ChannelListing | null, channel: string, direction: "PUSH" | "PULL" | "EXPORT", status: "OK" | "SKIPPED" | "ERROR", message: string) {
  await db.insert(syncLogs).values({ channel, listingId: listing?.id ?? null, direction, status, message });
  if (listing && direction !== "EXPORT") {
    await db
      .update(channelListings)
      .set({ lastSyncedAt: new Date(), lastSyncStatus: `${direction} ${status}: ${message}`.slice(0, 300) })
      .where(eq(channelListings.id, listing.id));
  }
}

/** Nights a listing must show as unavailable. */
async function blockedNights(listing: ChannelListing, from: string, to: string) {
  const { totalBeds, free } = await getNightlyFree(from, to, listing.hallId ?? undefined);
  const out: string[] = [];
  for (const [night, n] of free) {
    // A whole-hall listing is unsellable once any bed is taken; a bed listing only when none are left.
    const blocked = totalBeds === 0 || (listing.scope === "HALL" ? n < totalBeds : n <= 0);
    if (blocked) out.push(night);
  }
  return out;
}

/** iCal feed the platform polls (Airbnb, Booking.com, Hostelworld…). */
export async function exportCalendar(listing: ChannelListing) {
  const from = todayIST();
  const nights = await blockedNights(listing, from, addDays(from, EXPORT_DAYS));
  const events: IcalEvent[] = [];
  for (const night of nights) {
    const last = events.at(-1);
    if (last && last.end === night) last.end = addDays(night, 1);
    else events.push({ uid: `${listing.id}-${night}@jhanvi-dorms`, start: night, end: addDays(night, 1), summary: "Booked" });
  }
  return buildCalendar(`${listing.name}`, events);
}

/** Push live counts to every API-connected listing. */
export async function pushAllChannels() {
  const listings = await db.select().from(channelListings).where(eq(channelListings.enabled, true));
  const from = todayIST();
  const to = addDays(from, PUSH_DAYS);
  for (const listing of listings) {
    const adapter = adapters[listing.channel];
    if (!adapter) continue; // iCal-only channel: it pulls our feed itself.
    if (!adapter.isConfigured()) {
      await db.update(channelListings).set({ lastSyncStatus: "API not configured yet" }).where(eq(channelListings.id, listing.id));
      continue;
    }
    try {
      const { totalBeds, free } = await getNightlyFree(from, to, listing.hallId ?? undefined);
      const inventory = [...free].map(([date, n]) => ({
        date,
        total: listing.scope === "HALL" ? 1 : totalBeds,
        available: listing.scope === "HALL" ? (n === totalBeds && totalBeds > 0 ? 1 : 0) : Math.max(0, n),
      }));
      const r = await adapter.pushInventory(listing, inventory);
      await log(listing, listing.channel, "PUSH", r.status, r.message);
    } catch (e) {
      await log(listing, listing.channel, "PUSH", "ERROR", e instanceof Error ? e.message : String(e));
    }
  }
}

/** Import reservations from a platform's iCal feed. */
export async function pullListing(listing: ChannelListing) {
  if (!listing.icalImportUrl) return;
  const channel = listing.channel as BookingSource;
  let events: IcalEvent[];
  try {
    const url = new URL(listing.icalImportUrl);
    if (url.protocol !== "https:") throw new Error("Import URL must start with https://");
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "JhanviDorms-CalendarSync/1.0" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    events = parseCalendar(await res.text());
  } catch (e) {
    await log(listing, channel, "PULL", "ERROR", `Could not read calendar: ${e instanceof Error ? e.message : e}`);
    return;
  }

  const today = todayIST();
  const reservations = events.filter((e) => !isBlockOnly(e.summary) && e.end > today && e.end > e.start);
  const existing = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.channelListingId, listing.id), ne(bookings.status, "CANCELLED")));
  const byRef = new Map(existing.map((b) => [b.externalRef, b]));
  const seen = new Set<string>();
  let created = 0, updated = 0, cancelled = 0;
  const problems: string[] = [];

  for (const ev of reservations) {
    const ref = `${listing.id}:${ev.uid}`;
    seen.add(ref);
    const prev = byRef.get(ref);
    if (prev) {
      if (prev.checkIn !== ev.start || prev.checkOut !== ev.end) {
        const r = await changeBookingDates(prev.id, ev.start, ev.end);
        if (r.ok) updated++;
        else problems.push(`${prev.code}: ${r.error}`);
      }
      continue;
    }
    let bedIds: string[] | undefined;
    if (listing.scope === "BED") {
      // Same bunk rules and hall order as website bookings.
      const avail = await getAvailability(db, ev.start, ev.end);
      const pool = listing.hallId ? avail.halls.filter((h) => h.id === listing.hallId) : avail.halls;
      bedIds = assignBeds(pool, 1) ?? undefined;
      if (!bedIds) {
        problems.push(`OVERBOOKING ${ev.start}→${ev.end}: no free bed`);
        continue;
      }
    }
    const r = await createBooking(
      {
        // A whole-unit listing books the hall, or the room if it is a private room (resolved from the hall).
        type: listing.scope === "HALL" ? "HALL" : "BEDS",
        hallId: listing.hallId ?? undefined,
        bedIds,
        bedsCount: 1,
        checkIn: ev.start,
        checkOut: ev.end,
        guestName: `${sourceLabels[channel] ?? channel} guest`,
        source: channel,
        externalRef: ref,
        channelListingId: listing.id,
        paymentStatus: "PAID",
        amount: 0,
        notes: `Imported from ${listing.name}${ev.summary ? ` (“${ev.summary}”)` : ""}. Paid on platform.`,
      },
      { allowPast: true },
    );
    if (r.ok) created++;
    else problems.push(`OVERBOOKING ${ev.start}→${ev.end}: ${r.error}`);
  }

  // Reservations that disappeared from the feed were cancelled on the platform.
  for (const b of existing) {
    if (b.externalRef && !seen.has(b.externalRef) && b.checkOut > today) {
      await cancelBooking(b.id);
      cancelled++;
    }
  }

  const summary = `${reservations.length} reservations in feed; ${created} new, ${updated} changed, ${cancelled} cancelled.`;
  await log(listing, channel, "PULL", problems.length ? "ERROR" : "OK", problems.length ? `${summary} Problems: ${problems.join("; ")}` : summary);
  if (created || updated || cancelled) await pushAllChannels();
}

export async function pullAllChannels() {
  const listings = await db.select().from(channelListings).where(eq(channelListings.enabled, true));
  for (const l of listings) if (l.icalImportUrl) await pullListing(l);
}

/** Call from any Server Action that changes occupancy: pushes after the response is sent. */
export function scheduleChannelPush() {
  after(async () => {
    try {
      await pushAllChannels();
    } catch (e) {
      console.error("channel push failed", e);
    }
  });
}
