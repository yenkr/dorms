"use client";

import { useActionState, useState } from "react";
import { createListing, type ActionState } from "@/app/actions/admin";
import { BOOKING_SOURCES, sourceLabels } from "@/config/site";

const platforms = BOOKING_SOURCES.filter((s) => !["WEBSITE", "ADMIN", "WALKIN"].includes(s));

export function NewListingForm({ halls }: { halls: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createListing, {});
  const [scope, setScope] = useState<"HALL" | "BED">("BED");
  return (
    <form action={action} className="card grid gap-4 sm:grid-cols-2">
      <h2 className="text-xl sm:col-span-2">Add a platform listing</h2>
      <div className="flex flex-col gap-1">
        <label htmlFor="channel">Platform</label>
        <select id="channel" name="channel" defaultValue="AIRBNB">
          {platforms.map((p) => <option key={p} value={p}>{sourceLabels[p]}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="name">Name (for you)</label>
        <input id="name" name="name" placeholder="e.g. Airbnb – Shankar Hall whole" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="scope">The listing sells</label>
        <select id="scope" name="scope" value={scope} onChange={(e) => setScope(e.target.value as "HALL" | "BED")}>
          <option value="BED">Single beds</option>
          <option value="HALL">An entire hall</option>
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="hallId">Hall</label>
        <select id="hallId" name="hallId" defaultValue="" required={scope === "HALL"}>
          {scope === "BED" && <option value="">Any hall</option>}
          {halls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1 sm:col-span-2">
        <label htmlFor="icalImportUrl">Import URL (optional, platform’s iCal export)</label>
        <input id="icalImportUrl" name="icalImportUrl" placeholder="https://…" />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="externalListingId">Platform listing / room ID (optional)</label>
        <input id="externalListingId" name="externalListingId" />
      </div>
      <div className="flex items-end gap-3">
        <button className="btn-primary" disabled={pending}>{pending ? "Adding…" : "Add listing"}</button>
        {state.error && <span className="text-sm text-dusk">{state.error}</span>}
        {state.ok && <span className="text-sm text-green-700">{state.ok}</span>}
      </div>
    </form>
  );
}
