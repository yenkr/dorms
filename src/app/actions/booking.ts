"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { cancelBooking, createBooking } from "@/lib/bookings";
import { scheduleChannelPush } from "@/lib/channels/sync";
import { verifyGstin } from "@/lib/gstVerify";
import { createOrder, paymentsEnabled } from "@/lib/payments/razorpay";

export type BookingFormState = { error?: string };

const input = z.object({
  type: z.enum(["BEDS", "HALL", "ROOM"]),
  checkIn: z.string(),
  checkOut: z.string(),
  bedsCount: z.coerce.number().int().min(1).max(100).optional(),
  guests: z.coerce.number().int().min(1).max(100).optional(),
  hallId: z.string().optional(),
  guestName: z.string().trim().min(2, "Please enter the guest name.").max(100),
  guestPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{10,16}$/, "Please enter a valid phone number."),
  notes: z.string().max(500).optional(),
  gstin: z.string().trim().max(20).optional(),
  gstName: z.string().trim().max(150).optional(),
  agree: z.literal("on", { message: "Please accept the terms and cancellation policy." }),
});

export async function createWebsiteBooking(_prev: BookingFormState, formData: FormData): Promise<BookingFormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in with Google to book." };

  const parsed = input.safeParse(Object.fromEntries([...formData.entries()].filter(([, v]) => v !== "")));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const d = parsed.data;

  // GST is optional; when given it must pass verification (re-checked here, not trusted from the browser).
  let gst: Parameters<typeof createBooking>[0]["gst"] = null;
  if (d.gstin) {
    const v = await verifyGstin(d.gstin);
    if (!v.ok) return { error: `GST: ${v.error}` };
    gst = { gstin: v.gstin, name: d.gstName, state: v.stateName, status: v.status, verified: v.online };
  }

  const online = paymentsEnabled();
  const result = await createBooking({
    type: d.type,
    checkIn: d.checkIn,
    checkOut: d.checkOut,
    bedsCount: d.type === "BEDS" ? d.bedsCount : undefined,
    hallId: d.type === "BEDS" ? undefined : d.hallId,
    guests: d.type === "BEDS" ? undefined : d.guests,
    guestName: d.guestName,
    guestEmail: user.email,
    guestPhone: d.guestPhone,
    userId: user.id,
    source: "WEBSITE",
    notes: d.notes,
    gst,
    status: online ? "PENDING" : "CONFIRMED",
    paymentStatus: online ? "UNPAID" : "PAY_AT_PROPERTY",
  });
  if (!result.ok) return { error: result.error };

  // Remember the phone number on the user's profile.
  await db.update(schema.users).set({ phone: d.guestPhone }).where(eq(schema.users.id, user.id));

  if (online) {
    const order = await createOrder(result.booking.amount, result.booking.code, { bookingId: result.booking.id });
    await db.insert(schema.payments).values({ bookingId: result.booking.id, providerOrderId: order.id, amount: result.booking.amount });
  }
  scheduleChannelPush();
  redirect(`/my-bookings/${result.booking.code}?new=1`);
}

export async function cancelMyBooking(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const id = String(formData.get("bookingId"));
  const [b] = await db.select().from(schema.bookings).where(and(eq(schema.bookings.id, id), eq(schema.bookings.userId, user.id)));
  if (!b || !["PENDING", "CONFIRMED"].includes(b.status)) return;
  await cancelBooking(b.id, user.id);
  scheduleChannelPush();
  refresh();
}
