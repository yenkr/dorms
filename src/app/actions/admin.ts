"use server";

import { ADMIN_BASE } from "@/config/admin";
import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { BOOKING_SOURCES, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import { BOOKING_STATUSES, PAYMENT_STATUSES } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { changeBookingDates, createBooking } from "@/lib/bookings";
import { pullAllChannels, pullListing, pushAllChannels, scheduleChannelPush } from "@/lib/channels/sync";

export type ActionState = { error?: string; ok?: string };
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function adminCreateBooking(_prev: ActionState, f: FormData): Promise<ActionState> {
  await requireAdmin();
  const mode = str(f, "mode"); // "pick" | "count" | "hall"
  const source = str(f, "source") as BookingSource;
  if (!BOOKING_SOURCES.includes(source)) return { error: "Choose a source." };
  const bedIds = f.getAll("bedIds").map(String).filter(Boolean);
  const amountRaw = str(f, "amount");
  const status = str(f, "status") as (typeof BOOKING_STATUSES)[number];
  const paymentStatus = str(f, "paymentStatus") as (typeof PAYMENT_STATUSES)[number];
  if (mode === "pick" && !bedIds.length) return { error: "Tick at least one bed." };

  const r = await createBooking(
    {
      type: mode === "hall" ? "HALL" : "BEDS",
      checkIn: str(f, "checkIn"),
      checkOut: str(f, "checkOut"),
      bedIds: mode === "pick" ? bedIds : undefined,
      bedsCount: mode === "count" ? Number(str(f, "bedsCount")) : undefined,
      hallId: mode === "hall" ? str(f, "hallId") : undefined,
      guestName: str(f, "guestName") || "Blocked",
      guestEmail: str(f, "guestEmail"),
      guestPhone: str(f, "guestPhone"),
      source,
      externalRef: str(f, "externalRef") || null,
      status: BOOKING_STATUSES.includes(status) ? status : "CONFIRMED",
      paymentStatus: PAYMENT_STATUSES.includes(paymentStatus) ? paymentStatus : "PAY_AT_PROPERTY",
      notes: str(f, "notes"),
      amount: amountRaw ? Math.max(0, Math.round(Number(amountRaw))) : undefined,
    },
    { allowPast: true },
  );
  if (!r.ok) return { error: r.error };
  scheduleChannelPush();
  redirect(`${ADMIN_BASE}/bookings/${r.booking.id}`);
}

export async function setBookingStatus(f: FormData) {
  await requireAdmin();
  const status = str(f, "status") as (typeof BOOKING_STATUSES)[number];
  if (!BOOKING_STATUSES.includes(status)) return;
  const id = str(f, "id");
  const [current] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, id));
  if (!current) return;
  if (current.status === "CANCELLED" && status !== "CANCELLED") {
    // Re-check beds before restoring: keeps the same beds if free, else reassigns.
    const r = await changeBookingDates(id, current.checkIn, current.checkOut);
    if (!r.ok) redirect(`${ADMIN_BASE}/bookings/${id}?error=${encodeURIComponent(`Cannot restore: ${r.error}`)}`);
  }
  await db.update(schema.bookings).set({ status, updatedAt: new Date() }).where(eq(schema.bookings.id, id));
  scheduleChannelPush();
  refresh();
}

export async function updateBookingDetails(f: FormData) {
  await requireAdmin();
  const paymentStatus = str(f, "paymentStatus") as (typeof PAYMENT_STATUSES)[number];
  await db
    .update(schema.bookings)
    .set({
      guestName: str(f, "guestName") || "Guest",
      guestPhone: str(f, "guestPhone") || null,
      guestEmail: str(f, "guestEmail") || null,
      notes: str(f, "notes") || null,
      amount: Math.max(0, Math.round(Number(str(f, "amount")) || 0)),
      ...(PAYMENT_STATUSES.includes(paymentStatus) ? { paymentStatus } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.bookings.id, str(f, "id")));
  refresh();
}

export async function adminChangeDates(_prev: ActionState, f: FormData): Promise<ActionState> {
  await requireAdmin();
  const r = await changeBookingDates(str(f, "id"), str(f, "checkIn"), str(f, "checkOut"));
  if (!r.ok) return { error: r.error };
  scheduleChannelPush();
  refresh();
  return { ok: "Dates updated." };
}

export async function saveHall(f: FormData) {
  await requireAdmin();
  await db
    .update(schema.halls)
    .set({
      name: str(f, "name"),
      description: str(f, "description"),
      bedPrice: Math.max(0, Math.round(Number(str(f, "bedPrice")))),
      hallPrice: Math.max(0, Math.round(Number(str(f, "hallPrice")))),
    })
    .where(eq(schema.halls.id, str(f, "id")));
  refresh();
}

export async function toggleBed(f: FormData) {
  await requireAdmin();
  await db.update(schema.beds).set({ active: str(f, "active") === "1" }).where(eq(schema.beds.id, str(f, "id")));
  scheduleChannelPush();
  refresh();
}

export async function createListing(_prev: ActionState, f: FormData): Promise<ActionState> {
  await requireAdmin();
  const channel = str(f, "channel");
  const scope = str(f, "scope") === "HALL" ? "HALL" : "BED";
  const hallId = str(f, "hallId") || null;
  const icalImportUrl = str(f, "icalImportUrl") || null;
  if (!BOOKING_SOURCES.includes(channel as BookingSource)) return { error: "Choose a platform." };
  if (scope === "HALL" && !hallId) return { error: "A whole-hall listing needs a hall." };
  if (icalImportUrl && !icalImportUrl.startsWith("https://")) return { error: "The import URL must start with https://" };
  await db.insert(schema.channelListings).values({
    channel,
    scope,
    hallId,
    icalImportUrl,
    name: str(f, "name") || `${channel} listing`,
    externalListingId: str(f, "externalListingId") || null,
  });
  refresh();
  return { ok: "Listing added." };
}

export async function updateListing(f: FormData) {
  await requireAdmin();
  const icalImportUrl = str(f, "icalImportUrl") || null;
  if (icalImportUrl && !icalImportUrl.startsWith("https://")) return;
  await db
    .update(schema.channelListings)
    .set({ icalImportUrl, externalListingId: str(f, "externalListingId") || null, enabled: str(f, "enabled") === "1" })
    .where(eq(schema.channelListings.id, str(f, "id")));
  refresh();
}

export async function deleteListing(f: FormData) {
  await requireAdmin();
  await db.delete(schema.channelListings).where(eq(schema.channelListings.id, str(f, "id")));
  refresh();
}

export async function syncNow(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  if (id) {
    const [l] = await db.select().from(schema.channelListings).where(eq(schema.channelListings.id, id));
    if (l) await pullListing(l);
  } else {
    await pullAllChannels();
  }
  await pushAllChannels();
  refresh();
}

export async function setUserRole(f: FormData) {
  const me = await requireAdmin();
  const id = str(f, "id");
  if (id === me.id) return; // don't lock yourself out
  await db.update(schema.users).set({ role: str(f, "role") === "ADMIN" ? "ADMIN" : "USER" }).where(eq(schema.users.id, id));
  refresh();
}
