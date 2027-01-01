import { describeBooking } from "@/lib/describe";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_BASE } from "@/config/admin";
import { and, desc, eq, gt, like, lt, or, type SQL } from "drizzle-orm";
import Link from "next/link";
import { StatusChip } from "@/components/StatusChip";
import { BOOKING_SOURCES, sourceLabels, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import { BOOKING_STATUSES } from "@/db/schema";
import { getBookingBeds } from "@/lib/bookings";
import { addDays, formatDate, formatINR, isValidDate } from "@/lib/dates";

const b = schema.bookings;

export default async function AdminBookings({ searchParams }: PageProps<"/jd-console-r7hmik2w8/bookings">) {
  await requireAdmin(); // per-request + auth before any data access
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const q = get("q"), status = get("status"), source = get("source"), date = get("date");

  const where: SQL[] = [];
  if (q) {
    const pat = `%${q}%`;
    where.push(or(like(b.code, pat), like(b.guestName, pat), like(b.guestPhone, pat), like(b.guestEmail, pat))!);
  }
  if ((BOOKING_STATUSES as readonly string[]).includes(status)) where.push(eq(b.status, status as (typeof BOOKING_STATUSES)[number]));
  if ((BOOKING_SOURCES as readonly string[]).includes(source)) where.push(eq(b.source, source));
  if (isValidDate(date)) where.push(and(lt(b.checkIn, addDays(date, 1)), gt(b.checkOut, date))!);

  const rows = await db
    .select({ b, hallName: schema.halls.name })
    .from(b)
    .leftJoin(schema.halls, eq(schema.halls.id, b.hallId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(b.checkIn))
    .limit(200);
  const bedMap = await getBookingBeds(rows.map((r) => r.b.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold text-dusk">Bookings</h1>
        <Link href={`${ADMIN_BASE}/bookings/new`} className="btn-primary">+ New booking / block</Link>
      </div>
      <form className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={q} placeholder="Code, name, phone, email" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="date">Staying on</label>
          <input id="date" name="date" type="date" defaultValue={date} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={status}>
            <option value="">Any</option>
            {BOOKING_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="source">Source</label>
          <select id="source" name="source" defaultValue={source}>
            <option value="">Any</option>
            {BOOKING_SOURCES.map((s) => <option key={s} value={s}>{sourceLabels[s]}</option>)}
          </select>
        </div>
        <button className="btn-primary">Filter</button>
        <Link href={`${ADMIN_BASE}/bookings`} className="btn-ghost">Clear</Link>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-cream/60 text-left">
            <tr>
              {["Code", "Guest", "Stay", "Beds", "Source", "Status", "Payment", "Amount"].map((h) => (
                <th key={h} className="px-4 py-3 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ b: r, hallName }) => (
              <tr key={r.id} className="border-t border-cream hover:bg-sand">
                <td className="px-4 py-3 font-mono"><Link href={`${ADMIN_BASE}/bookings/${r.id}`} className="text-saffron-dark hover:underline">{r.code}</Link></td>
                <td className="px-4 py-3">{r.guestName}<br /><span className="text-xs text-ash">{r.guestPhone}</span></td>
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.checkIn)} →<br />{formatDate(r.checkOut)}</td>
                <td className="px-4 py-3">
                  {r.type === "BEDS" ? describeBooking(r) : <b>{describeBooking(r, hallName)}</b>}
                  <br />
                  <span className="text-xs text-ash">{(bedMap.get(r.id) ?? []).map((x) => x.label).join(", ")}</span>
                </td>
                <td className="px-4 py-3">{sourceLabels[r.source as BookingSource] ?? r.source}</td>
                <td className="px-4 py-3"><StatusChip value={r.status} /></td>
                <td className="px-4 py-3"><StatusChip value={r.paymentStatus} /></td>
                <td className="px-4 py-3 text-right">{formatINR(r.amount)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-ash">No bookings match.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
