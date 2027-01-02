"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createWebsiteBooking, type BookingFormState } from "@/app/actions/booking";
import { GoogleSignInButton } from "@/components/AuthButtons";
import { site } from "@/config/site";
import { GstFields } from "./GstFields";
import { addDays, formatDate, formatINR, nightsBetween, todayIST } from "@/lib/dates";

type Mode = "solo" | "group" | "hall" | "deluxe";
type HallInfo = {
  id: string;
  name: string;
  description: string;
  kind: "DORM" | "ROOM";
  maxGuests: number | null;
  bedPrice: number;
  hallPrice: number;
  totalBeds: number;
  freeBeds: number;
  wholeHallAvailable: boolean;
};
type Availability = { nights: number; totalBeds: number; freeBeds: number; halls: HallInfo[] };

export function BookingForm({ user, paymentsOnline }: { user: { name: string; email: string } | null; paymentsOnline: boolean }) {
  const params = useSearchParams();
  const today = todayIST();
  const initialMode = (["solo", "group", "hall", "deluxe"] as const).find((m) => m === params.get("mode")) ?? "solo";

  const [mode, setMode] = useState<Mode>(initialMode);
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDays(today, 1));
  const [count, setCount] = useState(2);
  const [roomGuests, setRoomGuests] = useState(2);
  const [hallId, setHallId] = useState<string>("");
  const [avail, setAvail] = useState<Availability | null>(null);
  const [availError, setAvailError] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [state, formAction, pending] = useActionState<BookingFormState, FormData>(createWebsiteBooking, {});

  useEffect(() => {
    if (checkOut <= checkIn) return;
    const ctrl = new AbortController();
    const key = `${checkIn}|${checkOut}`;
    fetch(`/api/availability?checkIn=${checkIn}&checkOut=${checkOut}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Could not load availability");
        setAvail(j);
        setAvailError(null);
      })
      .catch((e) => {
        if (e.name === "AbortError") return;
        setAvail(null);
        setAvailError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadedKey(key);
      });
    return () => ctrl.abort();
  }, [checkIn, checkOut]);

  const loading = checkOut > checkIn && loadedKey !== `${checkIn}|${checkOut}`;
  const nights = checkOut > checkIn ? nightsBetween(checkIn, checkOut) : 0;
  const beds = mode === "solo" ? 1 : count;
  const dormHalls = avail?.halls.filter((h) => h.kind === "DORM") ?? [];
  const room = avail?.halls.find((h) => h.kind === "ROOM");
  const selectedHall = mode === "deluxe" ? room : dormHalls.find((h) => h.id === hallId);
  const wholeUnit = mode === "hall" || mode === "deluxe";
  const maxGroup = avail ? Math.max(1, avail.freeBeds) : 1;

  const estimate = (() => {
    if (!avail || !nights) return null;
    if (wholeUnit) return selectedHall ? selectedHall.hallPrice * nights : null;
    const prices = dormHalls.filter((h) => h.freeBeds > 0).map((h) => h.bedPrice);
    if (!prices.length) return null;
    return Math.min(...prices) * beds * nights;
  })();

  const unavailable =
    !avail ||
    !nights ||
    (wholeUnit ? !selectedHall?.wholeHallAvailable : avail.freeBeds < beds);

  return (
    <form action={formAction} className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
      <input type="hidden" name="type" value={mode === "deluxe" ? "ROOM" : mode === "hall" ? "HALL" : "BEDS"} />
      <input type="hidden" name="bedsCount" value={wholeUnit ? "" : beds} />
      <input type="hidden" name="hallId" value={wholeUnit ? (selectedHall?.id ?? "") : ""} />
      <input type="hidden" name="guests" value={mode === "deluxe" ? roomGuests : ""} />

      <div className="space-y-8">
        {/* 1. Dates */}
        <section className="card">
          <h2 className="text-xl text-dusk">1. Your dates</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="checkIn">Check-in ({site.checkInTime})</label>
              <input
                id="checkIn"
                name="checkIn"
                type="date"
                min={today}
                value={checkIn}
                onChange={(e) => {
                  const v = e.target.value;
                  setCheckIn(v);
                  if (checkOut <= v) setCheckOut(addDays(v, 1));
                }}
                required
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="checkOut">Check-out ({site.checkOutTime})</label>
              <input id="checkOut" name="checkOut" type="date" min={addDays(checkIn, 1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} required />
            </div>
          </div>
          <p className="mt-3 text-sm text-ash">
            {nights > 0 ? `${nights} night${nights > 1 ? "s" : ""}` : "Choose a check-out after check-in"}
            {avail && ` · ${avail.freeBeds} of ${avail.totalBeds} beds free`}
            {loading && " · checking…"}
          </p>
          {availError && <p className="mt-2 text-sm text-dusk">{availError}</p>}
        </section>

        {/* 2. Who's coming */}
        <section className="card">
          <h2 className="text-xl text-dusk">2. How are you staying?</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["solo", "Just me", "1 bunk bed in a shared hall"],
                ["group", "Small group", "Choose number of beds"],
                ["hall", "Entire hall", "Private hall for your group"],
                ["deluxe", "Deluxe room", `Double bed, up to ${room?.maxGuests ?? 4} adults`],
              ] as const
            ).map(([m, title, sub]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-xl border p-4 text-left transition ${mode === m ? "border-saffron bg-saffron/10 ring-2 ring-saffron/30" : "border-cream bg-white hover:border-saffron/40"}`}
              >
                <p className="font-semibold">{title}</p>
                <p className="text-xs text-ash">{sub}</p>
              </button>
            ))}
          </div>

          {mode === "group" && (
            <div className="mt-6 flex items-center gap-4">
              <span className="text-sm font-medium">Beds needed</span>
              <div className="flex items-center rounded-full border border-cream bg-white">
                <button type="button" className="px-4 py-2 text-lg" onClick={() => setCount((c) => Math.max(2, c - 1))} aria-label="Fewer beds">−</button>
                <span className="w-10 text-center font-semibold">{count}</span>
                <button type="button" className="px-4 py-2 text-lg" onClick={() => setCount((c) => Math.min(maxGroup, c + 1))} aria-label="More beds">+</button>
              </div>
              <span className="text-xs text-ash">Bunk beds: each bunk has a Lower bed and an Upper bed; pairs in your group share a bunk, and we keep groups in one hall when we can.</span>
            </div>
          )}

          {mode === "hall" && (
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {dormHalls.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  disabled={!h.wholeHallAvailable}
                  onClick={() => setHallId(h.id)}
                  className={`rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${hallId === h.id ? "border-saffron bg-saffron/10 ring-2 ring-saffron/30" : "border-cream bg-white hover:border-saffron/40"}`}
                >
                  <p className="font-semibold">{h.name}</p>
                  <p className="text-sm">{h.totalBeds} beds · {h.totalBeds / 2} bunks</p>
                  <p className="mt-1 text-sm font-semibold text-saffron-dark">{formatINR(h.hallPrice)} / night</p>
                  <p className={`mt-1 text-xs ${h.wholeHallAvailable ? "text-green-700" : "text-dusk"}`}>
                    {h.wholeHallAvailable ? "Available" : `Not available (${h.totalBeds - h.freeBeds} booked)`}
                  </p>
                </button>
              ))}
              {!avail && <p className="text-sm text-ash">Choose dates to see halls.</p>}
            </div>
          )}

          {mode === "deluxe" && (
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {room ? (
                <>
                  <p className={`text-sm font-semibold ${room.wholeHallAvailable ? "text-green-700" : "text-dusk"}`}>
                    {room.name}: {room.wholeHallAvailable ? `available · ${formatINR(room.hallPrice)} / night` : "not available for these dates"}
                  </p>
                  <label className="flex items-center gap-2">
                    Guests
                    <select value={roomGuests} onChange={(e) => setRoomGuests(Number(e.target.value))}>
                      {Array.from({ length: room.maxGuests ?? 4 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>{n} adult{n > 1 ? "s" : ""}</option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <p className="text-sm text-ash">{avail ? "No private room is set up." : "Choose dates to see the room."}</p>
              )}
            </div>
          )}

          {!wholeUnit && avail && avail.freeBeds < beds && (
            <p className="mt-4 text-sm text-dusk">Only {avail.freeBeds} bed(s) free for these dates. Try other dates.</p>
          )}
        </section>

        {/* 3. Guest details */}
        <section className="card">
          <h2 className="text-xl text-dusk">3. Guest details</h2>
          {!user ? (
            <div className="mt-4 rounded-xl bg-cream/60 p-5">
              <p className="text-sm">Sign in with Google to finish booking. We use it to send your confirmation and keep your bookings in one place.</p>
              <div className="mt-4">
                <GoogleSignInButton callbackUrl="/book" />
              </div>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="guestName">Full name (as on ID)</label>
                <input id="guestName" name="guestName" defaultValue={user.name} required minLength={2} />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="guestPhone">Mobile number</label>
                <input id="guestPhone" name="guestPhone" type="tel" placeholder="+91 98xxxxxxx" required />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="email">Email</label>
                <input id="email" value={user.email} readOnly className="bg-sand text-ash" />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label htmlFor="notes">Anything we should know? (optional)</label>
                <textarea id="notes" name="notes" rows={2} maxLength={500} placeholder="Arrival time, group details, special requests" />
              </div>
              <GstFields />
              <label className="flex items-start gap-2 font-normal sm:col-span-2">
                <input type="checkbox" name="agree" required className="mt-1" />
                <span className="text-sm">
                  I agree to the <Link href="/terms" target="_blank" className="text-saffron-dark underline">terms &amp; conditions</Link> and the{" "}
                  <Link href="/cancellation-policy" target="_blank" className="text-saffron-dark underline">cancellation policy</Link>.
                </span>
              </label>
            </div>
          )}
        </section>
      </div>

      {/* Summary */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="card overflow-hidden p-0">
          <div className="sky-evening px-6 py-5 text-white">
            <p className="text-xs tracking-widest text-turmeric uppercase">Your stay</p>
            <p className="mt-1 font-display text-2xl">{mode === "deluxe" ? `${room?.name ?? "Deluxe room"} · ${roomGuests} adult${roomGuests > 1 ? "s" : ""}` : mode === "hall" ? selectedHall?.name ?? "Choose a hall" : `${beds} bed${beds > 1 ? "s" : ""}`}</p>
          </div>
          <dl className="space-y-2 px-6 py-5 text-sm">
            <div className="flex justify-between"><dt className="text-ash">Check-in</dt><dd>{checkIn ? formatDate(checkIn) : "–"}</dd></div>
            <div className="flex justify-between"><dt className="text-ash">Check-out</dt><dd>{checkOut ? formatDate(checkOut) : "–"}</dd></div>
            <div className="flex justify-between"><dt className="text-ash">Nights</dt><dd>{nights || "–"}</dd></div>
            <div className="flex justify-between border-t border-cream pt-3 text-base font-semibold">
              <dt>Total</dt>
              <dd>{estimate != null ? formatINR(estimate) : "–"}</dd>
            </div>
            <p className="text-xs text-ash">{paymentsOnline ? "You'll pay securely online with Razorpay." : "Pay at the property on arrival (cash / UPI)."}</p>
          </dl>
          <div className="px-6 pb-6">
            {state.error && <p className="mb-3 rounded-lg bg-dusk/10 p-3 text-sm text-dusk">{state.error}</p>}
            <button type="submit" className="btn-primary w-full py-3" disabled={!user || unavailable || pending || (wholeUnit && !selectedHall)}>
              {pending ? "Booking…" : paymentsOnline ? "Continue to payment" : "Confirm booking"}
            </button>
          </div>
        </div>
      </aside>
    </form>
  );
}
