import { requireAdmin } from "@/lib/auth";
import { io } from "next/cache";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getAvailability } from "@/lib/availability";
import { addDays, isValidDate, nightsBetween, nightsLabel, todayIST } from "@/lib/dates";
import { AdminBookingForm } from "./AdminBookingForm";

export default async function NewAdminBooking({ searchParams }: PageProps<"/jd-console-r7hmik2w8/bookings/new">) {
  await requireAdmin(); // per-request + auth before any data access
  const sp = await searchParams;
  await io(); // today's date must be read per request, not baked in at build time
  const today = todayIST();
  const checkIn = typeof sp.checkIn === "string" && isValidDate(sp.checkIn) ? sp.checkIn : today;
  let checkOut = typeof sp.checkOut === "string" && isValidDate(sp.checkOut) ? sp.checkOut : addDays(checkIn, 1);
  if (checkOut <= checkIn) checkOut = addDays(checkIn, 1);
  const bed = typeof sp.bed === "string" ? sp.bed : undefined;
  const [avail, bedRows] = await Promise.all([
    getAvailability(db, checkIn, checkOut),
    db.select().from(schema.beds).where(eq(schema.beds.active, true)).orderBy(asc(schema.beds.sortOrder)),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-dusk">New booking / block</h1>
      <p className="text-sm text-ash">
        Record walk-ins, phone bookings and bookings from other platforms, or block beds for maintenance. Saving updates connected channels automatically.
      </p>

      <form className="card flex flex-wrap items-end gap-3 p-4">
        <div className="flex flex-col gap-1"><label htmlFor="checkIn">Check-in</label><input id="checkIn" name="checkIn" type="date" defaultValue={checkIn} /></div>
        <div className="flex flex-col gap-1"><label htmlFor="checkOut">Check-out</label><input id="checkOut" name="checkOut" type="date" defaultValue={checkOut} /></div>
        {bed && <input type="hidden" name="bed" value={bed} />}
        <button className="btn-outline">Show free beds</button>
        <p className="text-sm text-ash">{nightsLabel(nightsBetween(checkIn, checkOut))} · {avail.freeBeds} of {avail.totalBeds} beds free</p>
      </form>

      <AdminBookingForm
        key={`${checkIn}-${checkOut}`}
        checkIn={checkIn}
        checkOut={checkOut}
        preselectBed={bed}
        halls={avail.halls.map((h) => ({
          id: h.id,
          name: h.name,
          bedPrice: h.bedPrice,
          hallPrice: h.hallPrice,
          totalBeds: h.totalBeds,
          wholeHallAvailable: h.wholeHallAvailable,
          beds: bedRows.filter((b) => b.hallId === h.id).map((b) => ({ id: b.id, label: b.label, free: h.freeBedIds.includes(b.id) })),
        }))}
      />
    </div>
  );
}
