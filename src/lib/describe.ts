/** Short human description of what a booking covers. */
export function describeBooking(b: { type: string; bedsCount: number; guests: number }, hallName?: string | null) {
  if (b.type === "ROOM") return `${hallName ?? "Private room"} · ${b.guests} adult${b.guests === 1 ? "" : "s"}`;
  if (b.type === "HALL") return `Entire ${hallName ?? "hall"}`;
  return `${b.bedsCount} bed${b.bedsCount === 1 ? "" : "s"}`;
}
