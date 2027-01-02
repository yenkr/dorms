import { requireAdmin } from "@/lib/auth";
import { io } from "next/cache";
import { ADMIN_BASE } from "@/config/admin";
import { and, desc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { sourceLabels, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import { getAvailability, getNightlyFree, getOccupancyGrid } from "@/lib/availability";
import { sourceColors } from "@/components/admin/sourceColors";
import { addDays, formatDate, isValidDate, todayIST } from "@/lib/dates";


const DAYS = 14;

export default async function AdminOverview({ searchParams }: PageProps<"/jd-console-r7hmik2w8">) {
  await requireAdmin(); // per-request + auth before any data access
  const sp = await searchParams;
  await io(); // today's date must be read per request, not baked in at build time
  const today = todayIST();
  const from = typeof sp.from === "string" && isValidDate(sp.from) ? sp.from : today;

  const [tonight, grid, week, arrivals, departures, errors] = await Promise.all([
    getAvailability(db, today, addDays(today, 1)),
    getOccupancyGrid(from, DAYS),
    getNightlyFree(today, addDays(today, 7)),
    db.select().from(schema.bookings).where(and(eq(schema.bookings.checkIn, today), ne(schema.bookings.status, "CANCELLED"))),
    db.select().from(schema.bookings).where(and(eq(schema.bookings.checkOut, today), ne(schema.bookings.status, "CANCELLED"))),
    db.select().from(schema.syncLogs).where(eq(schema.syncLogs.status, "ERROR")).orderBy(desc(schema.syncLogs.createdAt)).limit(3),
  ]);
  const weekOcc = week.totalBeds
    ? Math.round((100 * [...week.free.values()].reduce((s, f) => s + (week.totalBeds - f), 0)) / (week.totalBeds * 7))
    : 0;

  const stats = [
    ["Occupied tonight", `${tonight.totalBeds - tonight.freeBeds} / ${tonight.totalBeds}`],
    ["Free tonight", String(tonight.freeBeds)],
    ["Arrivals today", String(arrivals.length)],
    ["Departures today", String(departures.length)],
    ["Next 7 days occupancy", `${weekOcc}%`],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold text-dusk">Overview</h1>
        <Link href={`${ADMIN_BASE}/bookings/new`} className="btn-primary">+ New booking / block</Link>
      </div>

      {errors.length > 0 && (
        <div className="rounded-2xl border border-dusk/30 bg-dusk/5 p-4 text-sm">
          <p className="font-semibold text-dusk">Channel sync problems</p>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((e) => (
              <li key={e.id}>
                {sourceLabels[e.channel as BookingSource] ?? e.channel}: {e.message}
              </li>
            ))}
          </ul>
          <Link href={`${ADMIN_BASE}/channels`} className="mt-2 inline-block font-semibold text-dusk underline">Open channels</Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {stats.map(([k, v]) => (
          <div key={k} className="card p-4">
            <p className="text-xs text-ash">{k}</p>
            <p className="mt-1 font-display text-2xl font-bold">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {tonight.halls.map((h) => (
          <div key={h.id} className="card p-4">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">{h.name}</span>
              <span>{h.totalBeds - h.freeBeds}/{h.totalBeds} booked tonight</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream">
              <div className="h-full bg-gradient-to-r from-saffron to-marigold" style={{ width: `${h.totalBeds ? (100 * (h.totalBeds - h.freeBeds)) / h.totalBeds : 0}%` }} />
            </div>
          </div>
        ))}
      </div>

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl">Occupancy, {formatDate(from)} – {formatDate(addDays(from, DAYS - 1))}</h2>
          <div className="flex gap-2 text-sm">
            <Link className="btn-ghost py-1.5" href={`${ADMIN_BASE}?from=${addDays(from, -DAYS)}`}>← Earlier</Link>
            <Link className="btn-ghost py-1.5" href={`${ADMIN_BASE}`}>Today</Link>
            <Link className="btn-ghost py-1.5" href={`${ADMIN_BASE}?from=${addDays(from, DAYS)}`}>Later →</Link>
          </div>
        </div>
        <p className="mb-3 text-xs text-ash">Click an empty cell to book or block that bed; click a booking to manage it.</p>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0.5 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white px-2 text-left">Bed</th>
                {grid.nights.map((n) => (
                  <th key={n} className={`min-w-14 px-1 py-1 font-medium ${n === today ? "text-saffron-dark" : "text-ash"}`}>
                    {formatDate(n, { weekday: "short" })}
                    <br />
                    {formatDate(n, { day: "numeric", month: "short" })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.halls.map((h) => [
                <tr key={h.id}>
                  <td colSpan={grid.nights.length + 1} className="pt-3 pb-1 font-display text-sm font-bold text-dusk">{h.name}</td>
                </tr>,
                ...h.beds.map((b) => (
                  <tr key={b.id}>
                    <td className={`sticky left-0 bg-white px-2 font-mono whitespace-nowrap ${b.active ? "" : "text-ash line-through"}`}>{b.label}</td>
                    {b.cells.map((c, i) => {
                      const night = grid.nights[i];
                      if (!b.active) return <td key={night} className="rounded bg-stone-200" title="Bed inactive" />;
                      if (!c)
                        return (
                          <td key={night} className="p-0">
                            <Link
                              href={`${ADMIN_BASE}/bookings/new?checkIn=${night}&checkOut=${addDays(night, 1)}&bed=${b.id}`}
                              className="block h-7 rounded bg-green-50 hover:bg-green-200"
                              title={`Free · ${b.label} · ${night}`}
                            />
                          </td>
                        );
                      const startsHere = i === 0 || b.cells[i - 1]?.bookingId !== c.bookingId;
                      return (
                        <td key={night} className="p-0">
                          <Link
                            href={`${ADMIN_BASE}/bookings/${c.bookingId}`}
                            className={`block h-7 truncate rounded px-1 leading-7 ${sourceColors[c.source] ?? "bg-stone-500 text-white"} ${c.status === "PENDING" ? "opacity-60" : ""}`}
                            title={`${c.code} · ${c.guestName} · ${sourceLabels[c.source as BookingSource] ?? c.source} · ${c.status}`}
                          >
                            {startsHere ? c.guestName : ""}
                          </Link>
                        </td>
                      );
                    })}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          {Object.entries(sourceColors).map(([k, cls]) => (
            <span key={k} className={`chip ${cls}`}>{sourceLabels[k as BookingSource]}</span>
          ))}
          <span className="chip bg-green-50 text-green-800">Free</span>
          <span className="chip bg-stone-200 text-stone-700">Inactive bed</span>
        </div>
      </section>
    </div>
  );
}
