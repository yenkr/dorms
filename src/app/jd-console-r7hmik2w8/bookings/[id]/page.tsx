import { describeBooking } from "@/lib/describe";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_BASE } from "@/config/admin";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { setBookingStatus, updateBookingDetails } from "@/app/actions/admin";
import { StatusChip } from "@/components/StatusChip";
import { sourceLabels, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import { PAYMENT_STATUSES } from "@/db/schema";
import { getBookingBeds } from "@/lib/bookings";
import { formatDate, formatINR, nightsBetween, nightsLabel } from "@/lib/dates";
import { ChangeDatesForm } from "./ChangeDatesForm";

const transitions: Record<string, [string, string][]> = {
  PENDING: [["CONFIRMED", "Confirm"], ["CANCELLED", "Cancel"]],
  CONFIRMED: [["CHECKED_IN", "Check in"], ["CANCELLED", "Cancel"]],
  CHECKED_IN: [["CHECKED_OUT", "Check out"]],
  CHECKED_OUT: [["CHECKED_IN", "Undo check-out"]],
  CANCELLED: [["CONFIRMED", "Restore"]],
};

export default async function AdminBookingDetail({ params, searchParams }: PageProps<"/jd-console-r7hmik2w8/bookings/[id]">) {
  await requireAdmin(); // per-request + auth before any data access
  const { id } = await params;
  const { error } = await searchParams;
  const [row] = await db
    .select({ b: schema.bookings, hallName: schema.halls.name, user: schema.users })
    .from(schema.bookings)
    .leftJoin(schema.halls, eq(schema.halls.id, schema.bookings.hallId))
    .leftJoin(schema.users, eq(schema.users.id, schema.bookings.userId))
    .where(eq(schema.bookings.id, id));
  if (!row) notFound();
  const { b, hallName, user } = row;
  const bedList = (await getBookingBeds([b.id])).get(b.id) ?? [];

  return (
    <div className="space-y-6">
      <Link href={`${ADMIN_BASE}/bookings`} className="text-sm text-saffron-dark hover:underline">← All bookings</Link>
      {typeof error === "string" && <p className="rounded-lg bg-dusk/10 p-3 text-sm text-dusk">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-mono text-3xl font-bold text-dusk">{b.code}</h1>
        <StatusChip value={b.status} />
        <StatusChip value={b.paymentStatus} />
        <span className="chip bg-cream">{sourceLabels[b.source as BookingSource] ?? b.source}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-3 text-sm">
          <h2 className="text-xl">Stay</h2>
          <p><b>{describeBooking(b, hallName)}</b> · {formatDate(b.checkIn)} → {formatDate(b.checkOut)} ({nightsLabel(nightsBetween(b.checkIn, b.checkOut))})</p>
          <p>Beds: {bedList.map((x) => x.label).join(", ")}</p>
          {b.gstin && (
            <p>
              GST: <span className="font-mono">{b.gstin}</span>
              {b.gstName ? ` · ${b.gstName}` : ""} · {b.gstState} ·{" "}
              {b.gstVerified ? <span className="text-green-700">verified on GST portal{b.gstStatus ? ` (${b.gstStatus})` : ""}</span> : <span className="text-ash">format checked only</span>}
            </p>
          )}
          {b.externalRef && <p className="text-ash">External ref: {b.externalRef}</p>}
          {user && <p className="text-ash">Booked by account: {user.name} ({user.email})</p>}
          <p className="text-ash">Created {b.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
          <div className="flex flex-wrap gap-2 pt-2">
            {(transitions[b.status] ?? []).map(([to, label]) => (
              <form key={to} action={setBookingStatus}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="status" value={to} />
                <button className={to === "CANCELLED" ? "btn-danger" : "btn-outline"}>{label}</button>
              </form>
            ))}
          </div>
        </section>

        <section className="card">
          <h2 className="text-xl">Change dates</h2>
          <p className="mt-1 text-sm text-ash">Keeps the same beds if free, otherwise reassigns. Channels update automatically.</p>
          <ChangeDatesForm id={b.id} checkIn={b.checkIn} checkOut={b.checkOut} />
        </section>
      </div>

      <form action={updateBookingDetails} className="card grid gap-4 sm:grid-cols-2">
        <h2 className="text-xl sm:col-span-2">Guest &amp; payment</h2>
        <input type="hidden" name="id" value={b.id} />
        <div className="flex flex-col gap-1"><label htmlFor="guestName">Guest name</label><input id="guestName" name="guestName" defaultValue={b.guestName} /></div>
        <div className="flex flex-col gap-1"><label htmlFor="guestPhone">Phone</label><input id="guestPhone" name="guestPhone" defaultValue={b.guestPhone ?? ""} /></div>
        <div className="flex flex-col gap-1"><label htmlFor="guestEmail">Email</label><input id="guestEmail" name="guestEmail" defaultValue={b.guestEmail ?? ""} /></div>
        <div className="flex flex-col gap-1"><label htmlFor="amount">Amount (₹) · now {formatINR(b.amount)}</label><input id="amount" name="amount" type="number" min={0} defaultValue={b.amount} /></div>
        <div className="flex flex-col gap-1">
          <label htmlFor="paymentStatus">Payment</label>
          <select id="paymentStatus" name="paymentStatus" defaultValue={b.paymentStatus}>
            {PAYMENT_STATUSES.map((p) => <option key={p} value={p}>{p.replace(/_/g, " ")}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2"><label htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={3} defaultValue={b.notes ?? ""} /></div>
        <div><button className="btn-primary">Save</button></div>
      </form>
    </div>
  );
}
