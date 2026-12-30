import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { scheduleChannelPush } from "@/lib/channels/sync";
import { verifyWebhookSignature } from "@/lib/payments/razorpay";

/** Razorpay webhook: subscribe to payment.captured in the Razorpay dashboard. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") ?? "")) {
    return new Response("invalid signature", { status: 400 });
  }
  const event = JSON.parse(raw) as {
    event: string;
    payload?: { payment?: { entity?: { id: string; order_id: string } } };
  };
  const p = event.payload?.payment?.entity;
  if (event.event === "payment.captured" && p?.order_id) {
    const [payment] = await db
      .update(schema.payments)
      .set({ status: "PAID", providerPaymentId: p.id })
      .where(eq(schema.payments.providerOrderId, p.order_id))
      .returning();
    if (payment) {
      await db
        .update(schema.bookings)
        .set({ status: "CONFIRMED", paymentStatus: "PAID", updatedAt: new Date() })
        .where(eq(schema.bookings.id, payment.bookingId));
      scheduleChannelPush();
    }
  }
  return Response.json({ ok: true });
}
