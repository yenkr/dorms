import { db } from "@/db";
import { getAvailability } from "@/lib/availability";
import { validateDates } from "@/lib/bookings";
import { nightsBetween } from "@/lib/dates";

/** Public: free beds per hall for a date range. Never exposes guest data. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const checkIn = url.searchParams.get("checkIn") ?? "";
  const checkOut = url.searchParams.get("checkOut") ?? "";
  const error = validateDates(checkIn, checkOut, { allowPast: false });
  if (error) return Response.json({ error }, { status: 400 });
  const a = await getAvailability(db, checkIn, checkOut);
  return Response.json({
    nights: nightsBetween(checkIn, checkOut),
    totalBeds: a.totalBeds,
    freeBeds: a.freeBeds,
    halls: a.halls.map((h) => ({
      id: h.id,
      name: h.name,
      description: h.description,
      kind: h.kind,
      maxGuests: h.maxGuests,
      bedPrice: h.bedPrice,
      hallPrice: h.hallPrice,
      totalBeds: h.totalBeds,
      freeBeds: h.freeBeds,
      wholeHallAvailable: h.wholeHallAvailable,
    })),
  });
}
