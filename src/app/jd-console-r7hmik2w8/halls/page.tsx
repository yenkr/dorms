import { requireAdmin } from "@/lib/auth";
import { asc } from "drizzle-orm";
import { saveHall, toggleBed } from "@/app/actions/admin";
import { db, schema } from "@/db";

export default async function HallsPage() {
  await requireAdmin(); // per-request + auth before any data access
  const [hallRows, bedRows] = await Promise.all([
    db.select().from(schema.halls).orderBy(asc(schema.halls.sortOrder)),
    db.select().from(schema.beds).orderBy(asc(schema.beds.sortOrder)),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-dusk">Halls, beds &amp; prices</h1>
      <p className="text-sm text-ash">
        Price changes apply to new bookings. Switch a bed off for repairs: it is removed from sale on the website and on every channel. To add or remove beds, edit
        <code className="mx-1 rounded bg-cream px-1">src/config/site.ts</code> and run <code className="rounded bg-cream px-1">npm run db:seed</code>.
      </p>
      {hallRows.map((h) => {
        const hb = bedRows.filter((b) => b.hallId === h.id);
        return (
          <section key={h.id} className="card space-y-4">
            <form action={saveHall} className="grid gap-3 sm:grid-cols-[1fr_2fr_140px_140px_auto] sm:items-end">
              <input type="hidden" name="id" value={h.id} />
              <div className="flex flex-col gap-1"><label htmlFor={`n-${h.id}`}>Name</label><input id={`n-${h.id}`} name="name" defaultValue={h.name} /></div>
              <div className="flex flex-col gap-1"><label htmlFor={`d-${h.id}`}>Description</label><input id={`d-${h.id}`} name="description" defaultValue={h.description} /></div>
              <div className="flex flex-col gap-1"><label htmlFor={`b-${h.id}`}>₹ / bed / night</label><input id={`b-${h.id}`} name="bedPrice" type="number" min={0} defaultValue={h.bedPrice} /></div>
              <div className="flex flex-col gap-1"><label htmlFor={`h-${h.id}`}>₹ whole hall / night</label><input id={`h-${h.id}`} name="hallPrice" type="number" min={0} defaultValue={h.hallPrice} /></div>
              <button className="btn-outline">Save</button>
            </form>
            <div>
              <p className="mb-2 text-sm text-ash">{hb.filter((b) => b.active).length} of {hb.length} beds in service</p>
              <div className="flex flex-wrap gap-2">
                {hb.map((b) => (
                  <form key={b.id} action={toggleBed}>
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="active" value={b.active ? "0" : "1"} />
                    <button
                      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs ${b.active ? "border-green-200 bg-green-50 hover:bg-green-100" : "border-stone-300 bg-stone-200 text-stone-500 line-through"}`}
                      title={b.active ? "In service: click to take out of service" : "Out of service: click to restore"}
                    >
                      {b.label}
                    </button>
                  </form>
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
