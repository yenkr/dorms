import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { scheduleChannelPush } from "@/lib/channels/sync";
import { verifyPaymentSignature } from "@/lib/payments/razorpay";

/** Called by the browser after Razorpay Checkout succeeds. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("unauthorised", { status: 401 });
  const body = (await req.json()) as { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
  if (!verifyPaymentSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
    return new Response("invalid signature", { status: 400 });
  }
  const [payment] = await db
    .update(schema.payments)
    .set({ status: "PAID", providerPaymentId: body.razorpay_payment_id })
    .where(eq(schema.payments.providerOrderId, body.razorpay_order_id))
    .returning();
  if (!payment) return new Response("order not found", { status: 404 });
  await db
    .update(schema.bookings)
    .set({ status: "CONFIRMED", paymentStatus: "PAID", updatedAt: new Date() })
    .where(and(eq(schema.bookings.id, payment.bookingId), eq(schema.bookings.userId, user.id)));
  scheduleChannelPush();
  return Response.json({ ok: true });
}
