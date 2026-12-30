/* Logic self-test against a throwaway DB. Run: npm run test:logic */
import assert from "node:assert/strict";
import { db } from "../src/db";
import { getAvailability, getOccupancyGrid } from "../src/lib/availability";
import { cancelBooking, changeBookingDates, createBooking, refundPercent } from "../src/lib/bookings";
import { addDays, todayIST } from "../src/lib/dates";
import { buildCalendar, isBlockOnly, parseCalendar } from "../src/lib/channels/ical";
import { exportCalendar, pullListing } from "../src/lib/channels/sync";
import { schema } from "../src/db";
import { and, eq } from "drizzle-orm";

const d0 = addDays(todayIST(), 10);
const base = { guestName: "Test", source: "WEBSITE" as const };

async function main() {
  let a = await getAvailability(db, d0, addDays(d0, 2));
  assert.equal(a.totalBeds, 37);
  assert.equal(a.freeBeds, 37);

  // Group of 5 lands in one hall, tightest fit (Manikarnika, 11 beds)
  const g = await createBooking({ ...base, type: "BEDS", checkIn: d0, checkOut: addDays(d0, 2), bedsCount: 5 });
  assert.ok(g.ok, JSON.stringify(g));
  a = await getAvailability(db, d0, addDays(d0, 1));
  assert.equal(a.halls.find((h) => h.id === "hall-manikarnika")!.freeBeds, 6);
  assert.equal(g.ok && g.booking.amount, 5 * 499 * 2);

  // Whole Manikarnika now unavailable; Ganga available
  const hBad = await createBooking({ ...base, type: "HALL", hallId: "hall-manikarnika", checkIn: d0, checkOut: addDays(d0, 1) });
  assert.equal(hBad.ok, false);
  const hOk = await createBooking({ ...base, type: "HALL", hallId: "hall-ganga", checkIn: addDays(d0, 1), checkOut: addDays(d0, 3) });
  assert.ok(hOk.ok);
  assert.equal(hOk.ok && hOk.booking.amount, 6299 * 2);

  // Non-overlapping stay (checkout day == other's check-in) is fine
  const adj = await createBooking({ ...base, type: "HALL", hallId: "hall-ganga", checkIn: d0, checkOut: addDays(d0, 1) });
  assert.ok(adj.ok, "back-to-back stays must not clash");

  // Over-capacity request fails; night d0+1: 37 - 5 - 14 = 18 free
  a = await getAvailability(db, addDays(d0, 1), addDays(d0, 2));
  assert.equal(a.freeBeds, 18);
  assert.equal((await createBooking({ ...base, type: "BEDS", checkIn: addDays(d0, 1), checkOut: addDays(d0, 2), bedsCount: 19 })).ok, false);
  // 15-bed group spreads across halls
  const spread = await createBooking({ ...base, type: "BEDS", checkIn: addDays(d0, 1), checkOut: addDays(d0, 2), bedsCount: 15 });
  assert.ok(spread.ok);

  // Past dates blocked for website
  assert.equal((await createBooking({ ...base, type: "BEDS", checkIn: addDays(todayIST(), -2), checkOut: todayIST(), bedsCount: 1 })).ok, false);

  // Concurrency: 10 parallel requests for 3 remaining beds -> exactly 3 succeed
  const n = addDays(d0, 1);
  const left = (await getAvailability(db, n, addDays(n, 1))).freeBeds;
  assert.equal(left, 3);
  const results = await Promise.all(Array.from({ length: 10 }, () => createBooking({ ...base, type: "BEDS", checkIn: n, checkOut: addDays(n, 1), bedsCount: 1 })));
  assert.equal(results.filter((r) => r.ok).length, 3, "no double booking under concurrency");

  // Cancel frees beds
  if (hOk.ok) await cancelBooking(hOk.booking.id);
  assert.equal((await getAvailability(db, n, addDays(n, 1))).freeBeds, 14);

  // Date change keeps beds when possible
  if (g.ok) {
    const moved = await changeBookingDates(g.booking.id, addDays(d0, 5), addDays(d0, 7));
    assert.ok(moved.ok);
  }

  // Grid shape
  const grid = await getOccupancyGrid(d0, 14);
  assert.equal(grid.nights.length, 14);
  assert.equal(grid.halls.flatMap((h) => h.beds).length, 37);

  // Refund tiers
  const far = addDays(todayIST(), 10);
  assert.equal(refundPercent({ type: "BEDS", checkIn: far }), 100);
  assert.equal(refundPercent({ type: "HALL", checkIn: addDays(todayIST(), 5) }), 50);
  assert.equal(refundPercent({ type: "BEDS", checkIn: todayIST() }), 0);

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
