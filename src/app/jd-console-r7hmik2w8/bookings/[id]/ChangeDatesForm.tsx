"use client";

import { useActionState } from "react";
import { adminChangeDates, type ActionState } from "@/app/actions/admin";

export function ChangeDatesForm({ id, checkIn, checkOut }: { id: string; checkIn: string; checkOut: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(adminChangeDates, {});
  return (
    <form action={action} className="mt-4 flex flex-wrap items-end gap-3">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col gap-1"><label htmlFor="ci">Check-in</label><input id="ci" name="checkIn" type="date" defaultValue={checkIn} required /></div>
      <div className="flex flex-col gap-1"><label htmlFor="co">Check-out</label><input id="co" name="checkOut" type="date" defaultValue={checkOut} required /></div>
      <button className="btn-outline" disabled={pending}>{pending ? "Saving…" : "Update"}</button>
      {state.error && <p className="w-full text-sm text-dusk">{state.error}</p>}
      {state.ok && <p className="w-full text-sm text-green-700">{state.ok}</p>}
    </form>
  );
}
