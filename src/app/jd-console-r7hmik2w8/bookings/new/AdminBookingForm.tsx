"use client";

import { useActionState, useState } from "react";
import { adminCreateBooking, type ActionState } from "@/app/actions/admin";
import { BOOKING_SOURCES, sourceLabels } from "@/config/site";

type Hall = {
  id: string;
  name: string;
  bedPrice: number;
  hallPrice: number;
  totalBeds: number;
  wholeHallAvailable: boolean;
  beds: { id: string; label: string; free: boolean }[];
};

export function AdminBookingForm({ checkIn, checkOut, halls, preselectBed }: { checkIn: string; checkOut: string; halls: Hall[]; preselectBed?: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(adminCreateBooking, {});
  const [mode, setMode] = useState<"pick" | "count" | "hall">("pick");

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="checkIn" value={checkIn} />
      <input type="hidden" name="checkOut" value={checkOut} />
      <input type="hidden" name="mode" value={mode} />

      <section className="card">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["pick", "Pick specific beds"],
              ["count", "Number of beds (auto-assign)"],
              ["hall", "Entire hall / Deluxe room"],
            ] as const
          ).map(([m, label]) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={mode === m ? "btn-primary" : "btn-outline"}>
              {label}
            </button>
          ))}
        </div>

        {mode === "pick" && (
          <div className="mt-5 space-y-4">
            {halls.map((h) => (
              <div key={h.id}>
                <p className="mb-2 text-sm font-semibold">{h.name}</p>
                <div className="flex flex-wrap gap-2">
                  {h.beds.map((b) => (
                    <label
                      key={b.id}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs ${b.free ? "cursor-pointer border-cream bg-white has-checked:border-saffron has-checked:bg-saffron/10" : "cursor-not-allowed border-transparent bg-stone-100 text-stone-400 line-through"}`}
                    >
                      <input type="checkbox" name="bedIds" value={b.id} disabled={!b.free} defaultChecked={b.id === preselectBed && b.free} />
                      {b.label}
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {mode === "count" && (
          <div className="mt-5 flex flex-col gap-1 sm:w-48">
            <label htmlFor="bedsCount">Beds</label>
            <input id="bedsCount" name="bedsCount" type="number" min={1} max={halls.reduce((s, h) => s + h.beds.filter((b) => b.free).length, 0)} defaultValue={1} />
          </div>
        )}

        {mode === "hall" && (
          <div className="mt-5 flex flex-wrap gap-3">
            {halls.map((h) => (
              <label key={h.id} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${h.wholeHallAvailable ? "border-cream bg-white" : "bg-stone-100 text-stone-400"}`}>
                <input type="radio" name="hallId" value={h.id} disabled={!h.wholeHallAvailable} required />
                {h.name} ({h.totalBeds}) {!h.wholeHallAvailable && "– partly booked"}
              </label>
            ))}
          </div>
        )}
      </section>

      <section className="card grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="source">Source</label>
          <select id="source" name="source" defaultValue="WALKIN">
            {BOOKING_SOURCES.filter((s) => s !== "WEBSITE").map((s) => <option key={s} value={s}>{sourceLabels[s]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="externalRef">Platform booking ID (optional)</label>
          <input id="externalRef" name="externalRef" placeholder="e.g. HMXXXX" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue="CONFIRMED">
            <option value="CONFIRMED">Confirmed</option>
            <option value="CHECKED_IN">Checked in</option>
            <option value="PENDING">Pending</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="guestName">Guest name (or reason for block)</label>
          <input id="guestName" name="guestName" placeholder="e.g. Ramesh Kumar / Maintenance" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="guestPhone">Phone</label>
          <input id="guestPhone" name="guestPhone" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="guestEmail">Email</label>
          <input id="guestEmail" name="guestEmail" type="email" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="amount">Amount ₹ (blank = standard price)</label>
          <input id="amount" name="amount" type="number" min={0} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="paymentStatus">Payment</label>
          <select id="paymentStatus" name="paymentStatus" defaultValue="PAY_AT_PROPERTY">
            <option value="PAY_AT_PROPERTY">Pay at property</option>
            <option value="PAID">Paid</option>
            <option value="UNPAID">Unpaid</option>
          </select>
        </div>
        <div className="flex flex-col gap-1 sm:col-span-3">
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" name="notes" rows={2} />
        </div>
      </section>

      {state.error && <p className="rounded-lg bg-dusk/10 p-3 text-sm text-dusk">{state.error}</p>}
      <button className="btn-primary px-8 py-3" disabled={pending}>{pending ? "Saving…" : "Save booking"}</button>
    </form>
  );
}
