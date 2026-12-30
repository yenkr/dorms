import { requireAdmin } from "@/lib/auth";
import { asc, desc } from "drizzle-orm";
import { deleteListing, syncNow, updateListing } from "@/app/actions/admin";
import { sourceLabels, type BookingSource } from "@/config/site";
import { db, schema } from "@/db";
import { adapters } from "@/lib/channels/adapters";
import { CopyField } from "./CopyField";
import { NewListingForm } from "./NewListingForm";

export default async function ChannelsPage() {
  await requireAdmin(); // per-request + auth before any data access
  const [listings, hallRows, logs] = await Promise.all([
    db.select().from(schema.channelListings).orderBy(asc(schema.channelListings.createdAt)),
    db.select().from(schema.halls).orderBy(asc(schema.halls.sortOrder)),
    db.select().from(schema.syncLogs).orderBy(desc(schema.syncLogs.createdAt)).limit(40),
  ]);
  const base = (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const hallName = new Map(hallRows.map((h) => [h.id, h.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold text-dusk">Channels &amp; sync</h1>
        <form action={syncNow}><button className="btn-primary">Sync all now</button></form>
      </div>

      <div className="card space-y-2 text-sm">
        <p className="font-semibold">How it works</p>
        <ul className="list-disc space-y-1 pl-5 text-ash">
          <li><b>Our calendar → platform:</b> copy a listing’s <i>export URL</i> into the platform’s “import / sync calendar” setting (Airbnb, Booking.com, Hostelworld, Goibibo extranet if offered). The platform re-reads it every few hours, so dates booked anywhere close automatically.</li>
          <li><b>Platform → our calendar:</b> paste the platform’s own <i>export</i> iCal link into “Import URL”. We read it on every scheduled sync and on “Sync now”, and create the bookings here.</li>
          <li><b>API channels</b> (Goibibo / MakeMyTrip): live bed counts are pushed after every booking change once API credentials are set in the environment.</li>
          <li>Whole-hall listings close as soon as any bed in the hall is taken. Bed listings close only when no bed is left.</li>
        </ul>
      </div>

      {listings.map((l) => {
        const adapter = adapters[l.channel];
        return (
          <section key={l.id} className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-lg font-semibold">{l.name}</p>
                <p className="text-sm text-ash">
                  {sourceLabels[l.channel as BookingSource] ?? l.channel} · {l.scope === "HALL" ? `Whole hall: ${hallName.get(l.hallId ?? "")}` : `Single beds${l.hallId ? ` in ${hallName.get(l.hallId)}` : " (any hall)"}`}
                  {adapter && ` · API: ${adapter.isConfigured() ? "configured" : "not configured"}`}
                </p>
              </div>
              <span className={`chip ${l.enabled ? "bg-green-100 text-green-800" : "bg-stone-200"}`}>{l.enabled ? "Enabled" : "Paused"}</span>
            </div>
            <CopyField label="Export URL (give this to the platform)" value={`${base}/api/ical/${l.exportToken}.ics`} />
            <form action={updateListing} className="grid gap-3 sm:grid-cols-[1fr_200px_auto_auto] sm:items-end">
              <input type="hidden" name="id" value={l.id} />
              <div className="flex flex-col gap-1">
                <label htmlFor={`imp-${l.id}`}>Import URL (platform’s iCal export link)</label>
                <input id={`imp-${l.id}`} name="icalImportUrl" defaultValue={l.icalImportUrl ?? ""} placeholder="https://www.airbnb.co.in/calendar/ical/…" />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`ext-${l.id}`}>Platform listing / room ID</label>
                <input id={`ext-${l.id}`} name="externalListingId" defaultValue={l.externalListingId ?? ""} />
              </div>
              <label className="flex items-center gap-2 pb-2 font-normal">
                <input type="checkbox" name="enabled" value="1" defaultChecked={l.enabled} /> Enabled
              </label>
              <button className="btn-outline">Save</button>
            </form>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ash">
              <span>
                Last sync: {l.lastSyncedAt ? l.lastSyncedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "never"}
                {l.lastSyncStatus && ` · ${l.lastSyncStatus}`}
              </span>
              <div className="flex gap-2">
                <form action={syncNow}><input type="hidden" name="id" value={l.id} /><button className="btn-ghost py-1.5 text-xs">Sync this</button></form>
                <form action={deleteListing}><input type="hidden" name="id" value={l.id} /><button className="btn-danger py-1.5 text-xs">Remove</button></form>
              </div>
            </div>
          </section>
        );
      })}

      <NewListingForm halls={hallRows.map((h) => ({ id: h.id, name: h.name }))} />

      <section className="card p-0">
        <h2 className="px-6 pt-5 text-xl">Sync log</h2>
        <table className="mt-3 w-full text-xs">
          <tbody>
            {logs.map((g) => (
              <tr key={g.id} className="border-t border-cream align-top">
                <td className="px-6 py-2 whitespace-nowrap text-ash">{g.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td className="px-2 py-2">{sourceLabels[g.channel as BookingSource] ?? g.channel}</td>
                <td className="px-2 py-2">{g.direction}</td>
                <td className={`px-2 py-2 font-semibold ${g.status === "ERROR" ? "text-dusk" : g.status === "OK" ? "text-green-700" : "text-ash"}`}>{g.status}</td>
                <td className="px-6 py-2">{g.message}</td>
              </tr>
            ))}
            {!logs.length && <tr><td className="px-6 py-6 text-ash">No sync activity yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
