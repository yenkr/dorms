/* Logic self-test against a throwaway DB. Run: npm run test:logic */
import assert from "node:assert/strict";
import { db } from "../src/db";
import { getAvailability, getOccupancyGrid } from "../src/lib/availability";
import { cancelBooking, changeBookingDates, createBooking, getBookingBeds, refundPercent } from "../src/lib/bookings";
import { addDays, todayIST } from "../src/lib/dates";
import { buildCalendar, isBlockOnly, parseCalendar } from "../src/lib/channels/ical";
import { exportCalendar, pullListing } from "../src/lib/channels/sync";
import { schema } from "../src/db";
import { and, eq } from "drizzle-orm";

const d0 = addDays(todayIST(), 10);
const base = { guestName: "Test", source: "WEBSITE" as const };

async function main() {
  const labels = async (r: Awaited<ReturnType<typeof createBooking>>) => {
    assert.ok(r.ok, JSON.stringify(r));
    return ((await getBookingBeds([r.booking.id])).get(r.booking.id) ?? []).map((b) => b.label);
  };
  const stay = (from: string, nights = 1) => ({ checkIn: from, checkOut: addDays(from, nights) });

  // Layout: 12 → 14 → 10 bunk beds in allocation order, plus the Deluxe room (not counted as dorm beds)
  const a = await getAvailability(db, d0, addDays(d0, 2));
  assert.equal(a.totalBeds, 36);
  assert.equal(a.freeBeds, 36);
  assert.deepEqual(a.halls.map((h) => [h.name, h.totalBeds, h.kind]), [
    ["Assi Hall", 12, "DORM"],
    ["Ganga Hall", 14, "DORM"],
    ["Manikarnika Hall", 10, "DORM"],
    ["Deluxe Room", 1, "ROOM"],
  ]);

  // Bunk rules, all in the first hall (Assi)
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 1 })), ["A1-L"], "solo starts a bunk on the lower bed");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 1 })), ["A1-U"], "next solo takes the upper above, not a new lower");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 2 })), ["A2-L", "A2-U"], "a pair shares one bunk");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 3 })), ["A3-L", "A3-U", "A4-L"], "3 = one full bunk + one lower");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 1 })), ["A4-U"], "solo fills the half-used bunk");
  // Assi has 4 left: a group of 5 goes to the next hall in order (Ganga), kept together
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 5 })), ["G1-L", "G1-U", "G2-L", "G2-U", "G3-L"]);
  // Whole halls
  assert.equal((await createBooking({ ...base, type: "HALL", hallId: "hall-assi", ...stay(d0) })).ok, false, "partly booked hall can't be taken whole");
  const mk = await createBooking({ ...base, type: "HALL", hallId: "hall-manikarnika", ...stay(d0, 2) });
  assert.ok(mk.ok && mk.booking.type === "HALL" && mk.booking.amount === 4499 * 2 && mk.booking.bedsCount === 10);

  // Deluxe room: whole room, up to 4 adults, separate from dorm beds
  const before = (await getAvailability(db, d0, addDays(d0, 1))).freeBeds;
  assert.equal((await createBooking({ ...base, type: "ROOM", hallId: "room-deluxe", guests: 5, ...stay(d0) })).ok, false, "max 4 adults");
  const dlx = await createBooking({ ...base, type: "ROOM", hallId: "room-deluxe", guests: 4, ...stay(d0, 2) });
  assert.ok(dlx.ok && dlx.booking.type === "ROOM" && dlx.booking.guests === 4 && dlx.booking.amount === 2499 * 2);
  assert.equal((await getAvailability(db, d0, addDays(d0, 1))).freeBeds, before, "room booking doesn't use dorm beds");
  assert.equal((await createBooking({ ...base, type: "ROOM", hallId: "room-deluxe", guests: 1, ...stay(addDays(d0, 1)) })).ok, false, "room can't be double-booked");
  // Admin picking the room's bed, or booking it as a "hall", books the room
  const viaPick = await createBooking({ ...base, type: "BEDS", bedIds: ["room-deluxe-01"], ...stay(addDays(d0, 3)) });
  assert.ok(viaPick.ok && viaPick.booking.type === "ROOM");
  const viaHall = await createBooking({ ...base, type: "HALL", hallId: "room-deluxe", ...stay(addDays(d0, 5)) });
  assert.ok(viaHall.ok && viaHall.booking.type === "ROOM");

  // Big group spreads across halls in order 12 → 14 → 10 and never uses the Deluxe room
  const d1 = addDays(d0, 20);
  const all = await labels(await createBooking({ ...base, type: "BEDS", ...stay(d1), bedsCount: 36 }));
  assert.equal(all.length, 36);
  assert.ok(!all.includes("Double"));
  assert.deepEqual([...new Set(all.map((l) => l[0]))], ["A", "G", "M"]);
  assert.equal((await createBooking({ ...base, type: "BEDS", ...stay(d1), bedsCount: 1 })).ok, false, "37th bed fails though the room is free");

  // Past dates blocked for website
  assert.equal((await createBooking({ ...base, type: "BEDS", checkIn: addDays(todayIST(), -2), checkOut: todayIST(), bedsCount: 1 })).ok, false);

  // Concurrency: 10 parallel requests for the last 3 beds -> exactly 3 succeed
  const n = addDays(d0, 90); // away from the iCal test dates below
  assert.ok((await createBooking({ ...base, type: "BEDS", ...stay(n), bedsCount: 33 })).ok);
  const results = await Promise.all(Array.from({ length: 10 }, () => createBooking({ ...base, type: "BEDS", ...stay(n), bedsCount: 1 })));
  assert.equal(results.filter((r) => r.ok).length, 3, "no double booking under concurrency");

  // Cancel frees beds; date change works
  if (mk.ok) await cancelBooking(mk.booking.id);
  assert.ok((await getAvailability(db, d0, addDays(d0, 1))).halls.find((h) => h.id === "hall-manikarnika")!.wholeHallAvailable);
  if (dlx.ok) assert.ok((await changeBookingDates(dlx.booking.id, addDays(d0, 8), addDays(d0, 9))).ok);

  // Grid: 36 bunk beds + the room's bed
  const grid = await getOccupancyGrid(d0, 14);
  assert.equal(grid.nights.length, 14);
  assert.equal(grid.halls.flatMap((h) => h.beds).length, 37);

  // Refund tiers
  const far = addDays(todayIST(), 10);
  assert.equal(refundPercent({ type: "BEDS", checkIn: far }), 100);
  assert.equal(refundPercent({ type: "HALL", checkIn: addDays(todayIST(), 5) }), 50);
  assert.equal(refundPercent({ type: "BEDS", checkIn: todayIST() }), 0);
  assert.equal(refundPercent({ type: "ROOM", checkIn: addDays(todayIST(), 5) }), 100, "Deluxe follows bed tiers");

  // iCal round-trip + Airbnb echo filtering
  const cal = buildCalendar("Test", [{ uid: "a@b", start: "2027-01-05", end: "2027-01-08", summary: "Booked" }]);
  const parsed = parseCalendar(cal);
  assert.deepEqual(parsed[0], { uid: "a@b", start: "2027-01-05", end: "2027-01-08", summary: "Booked" });
  const airbnb = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTEND;VALUE=DATE:20270112\r\nDTSTART;VALUE=DATE:20270110\r\nUID:1418fb94e984-\r\n 9a0d@airbnb.com\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nDTSTART;VALUE=DATE:20270115\r\nDTEND;VALUE=DATE:20270116\r\nUID:x@airbnb.com\r\nSUMMARY:Airbnb (Not available)\r\nEND:VEVENT\r\nEND:VCALENDAR";
  const ev = parseCalendar(airbnb);
  assert.equal(ev.length, 2);
  assert.equal(ev[0].uid, "1418fb94e984-9a0d@airbnb.com");
  assert.equal(isBlockOnly(ev[0].summary), false);
  assert.equal(isBlockOnly(ev[1].summary), true);

  // iCal import: whole-hall Airbnb listing for Assi Hall, feed mocked
  const s1 = addDays(todayIST(), 40), s2 = addDays(todayIST(), 50);
  const ymd = (d: string) => d.replace(/-/g, "");
  let feed = `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:r1@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(s1)}\r\nDTEND;VALUE=DATE:${ymd(addDays(s1, 2))}\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:r2@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(s2)}\r\nDTEND;VALUE=DATE:${ymd(addDays(s2, 1))}\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b1@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(addDays(s1, 5))}\r\nDTEND;VALUE=DATE:${ymd(addDays(s1, 6))}\r\nSUMMARY:Airbnb (Not available)\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  globalThis.fetch = (async () => new Response(feed)) as typeof fetch;
  const [listing] = await db.insert(schema.channelListings).values({ channel: "AIRBNB", name: "Airbnb Assi whole", scope: "HALL", hallId: "hall-assi", icalImportUrl: "https://example.invalid/cal.ics" }).returning();
  await pullListing(listing);
  const imported = await db.select().from(schema.bookings).where(and(eq(schema.bookings.channelListingId, listing.id), eq(schema.bookings.status, "CONFIRMED")));
  assert.equal(imported.length, 2, "two real reservations imported, block-only event skipped");
  assert.equal((await getAvailability(db, s1, addDays(s1, 1))).halls.find((h) => h.id === "hall-assi")!.freeBeds, 0);
  await pullListing(listing); // idempotent
  assert.equal((await db.select().from(schema.bookings).where(eq(schema.bookings.channelListingId, listing.id))).length, 2);
  // r2 cancelled on Airbnb -> disappears from feed -> cancelled here
  feed = feed.replace(/BEGIN:VEVENT\r\nUID:r2[\s\S]*?END:VEVENT\r\n/, "");
  await pullListing(listing);
  const after2 = await db.select().from(schema.bookings).where(eq(schema.bookings.channelListingId, listing.id));
  assert.equal(after2.filter((b) => b.status === "CANCELLED").length, 1);
  // Export for another whole-hall listing on Assi shows the imported nights as blocked
  const [other] = await db.insert(schema.channelListings).values({ channel: "BOOKING_COM", name: "BDC Assi", scope: "HALL", hallId: "hall-assi" }).returning();
  const ics = await exportCalendar(other);
  assert.ok(ics.includes(`DTSTART;VALUE=DATE:${ymd(s1)}`) && ics.includes(`DTEND;VALUE=DATE:${ymd(addDays(s1, 2))}`));
  // Conflict: overlapping reservation for a now-full hall is reported, not double-booked
  feed = feed.replace("END:VCALENDAR", `BEGIN:VEVENT\r\nUID:r3@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(s1)}\r\nDTEND;VALUE=DATE:${ymd(addDays(s1, 1))}\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\nEND:VCALENDAR`);
  const [l2] = await db.select().from(schema.channelListings).where(eq(schema.channelListings.id, listing.id));
  await pullListing({ ...l2, id: listing.id });
  const [log] = await db.select().from(schema.syncLogs).where(eq(schema.syncLogs.status, "ERROR"));
  assert.ok(log?.message.includes("OVERBOOKING"), "overbooking is logged");

  console.log("All logic checks passed.");
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
