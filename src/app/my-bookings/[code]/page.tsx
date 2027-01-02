import { describeBooking } from "@/lib/describe";
import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cancelMyBooking } from "@/app/actions/booking";
import { StatusChip } from "@/components/StatusChip";
import { site } from "@/config/site";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getBookingBeds, refundPercent } from "@/lib/bookings";
import { formatDate, formatINR, nightsBetween, nightsLabel } from "@/lib/dates";
import { paymentsEnabled } from "@/lib/payments/razorpay";
import { PayButton } from "./PayButton";

export default function BookingDetailPage({ params, searchParams }: PageProps<"/my-bookings/[code]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <Link href="/my-bookings" className="text-sm text-saffron-dark hover:underline">← My bookings</Link>
      <Suspense fallback={<div className="card mt-6 h-80 animate-pulse" />}>
        <Detail params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Detail({ params, searchParams }: Pick<PageProps<"/my-bookings/[code]">, "params" | "searchParams">) {
  const { code } = await params;
  const isNew = (await searchParams).new === "1";
  const user = await requireUser(`/my-bookings/${code}`);
  const [row] = await db
    .select({ b: schema.bookings, hallName: schema.halls.name })
    .from(schema.bookings)
    .leftJoin(schema.halls, eq(schema.halls.id, schema.bookings.hallId))
    .where(and(eq(schema.bookings.code, code), eq(schema.bookings.userId, user.id)));
  if (!row) notFound();
  const { b, hallName } = row;
  const bedList = (await getBookingBeds([b.id])).get(b.id) ?? [];
  const nights = nightsBetween(b.checkIn, b.checkOut);
  const canCancel = ["PENDING", "CONFIRMED"].includes(b.status);
  const refund = refundPercent(b);
  const [payment] =
    b.status === "PENDING" && paymentsEnabled()
      ? await db.select().from(schema.payments).where(eq(schema.payments.bookingId, b.id)).orderBy(desc(schema.payments.createdAt)).limit(1)
      : [];

  return (
    <>
      {isNew && b.status === "CONFIRMED" && (
        <div className="mt-6 rounded-2xl bg-green-50 p-5 text-green-900">
          <p className="font-semibold">Booking confirmed. See you in Kashi!</p>
          <p className="text-sm">Please carry a valid photo ID for every guest at check-in.</p>
        </div>
      )}
      <div className="card mt-6 overflow-hidden p-0">
        <div className="sky-evening flex flex-wrap items-end justify-between gap-2 px-6 py-6 text-white">
          <div>
            <p className="font-mono text-sm text-turmeric">{b.code}</p>
            <h1 className="text-3xl">{describeBooking(b, hallName)}</h1>
          </div>
          <StatusChip value={b.status} />
        </div>
        <dl className="grid gap-4 p-6 text-sm sm:grid-cols-2">
          <div><dt className="text-ash">Check-in</dt><dd className="font-semibold">{formatDate(b.checkIn, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, from {site.checkInTime}</dd></div>
          <div><dt className="text-ash">Check-out</dt><dd className="font-semibold">{formatDate(b.checkOut, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}, by {site.checkOutTime}</dd></div>
          <div><dt className="text-ash">Guest</dt><dd>{b.guestName} · {b.guestPhone}</dd></div>
          <div><dt className="text-ash">Beds</dt><dd>{bedList.map((x) => x.label).join(", ") || "–"}</dd></div>
          <div><dt className="text-ash">Total ({nightsLabel(nights)})</dt><dd className="font-semibold">{formatINR(b.amount)}</dd></div>
          <div><dt className="text-ash">Payment</dt><dd><StatusChip value={b.paymentStatus} /></dd></div>
          <div className="sm:col-span-2">
            <dt className="text-ash">Address</dt>
            <dd>
              {site.address}.{" "}
              <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-saffron-dark hover:underline">Get directions ↗</a>
              {" · "}
              <a href={site.phoneHref} className="text-saffron-dark hover:underline">{site.phone}</a>
            </dd>
          </div>
          {b.gstin && (
            <div className="sm:col-span-2">
              <dt className="text-ash">GST details</dt>
              <dd>
                <span className="font-mono">{b.gstin}</span>
                {b.gstName ? ` · ${b.gstName}` : ""} · {b.gstState}
                {b.gstVerified ? ` · verified on GST portal${b.gstStatus ? ` (${b.gstStatus})` : ""}` : ""}
              </dd>
            </div>
          )}
        </dl>
        {payment && b.paymentStatus === "UNPAID" && (
          <div className="border-t border-cream p-6">
            <PayButton
              keyId={process.env.RAZORPAY_KEY_ID!}
              orderId={payment.providerOrderId!}
              amount={payment.amount}
              name={site.name}
              guest={{ name: b.guestName, email: b.guestEmail ?? "", contact: b.guestPhone ?? "" }}
            />
            <p className="mt-2 text-xs text-ash">Unpaid bookings are released after {site.pendingHoldMinutes} minutes.</p>
          </div>
        )}
        {canCancel && (
          <form action={cancelMyBooking} className="flex flex-wrap items-center justify-between gap-3 border-t border-cream p-6">
            <input type="hidden" name="bookingId" value={b.id} />
            <p className="text-sm text-ash">
              Cancelling now: <b>{refund}% refund</b> of amount paid under our{" "}
              <Link href="/cancellation-policy" className="text-saffron-dark underline">cancellation policy</Link>.
            </p>
            <button className="btn-danger">Cancel booking</button>
          </form>
        )}
      </div>
    </>
  );
}
