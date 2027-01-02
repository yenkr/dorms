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
import { checkGstin } from "../src/lib/gstin";
import { verifyGstin } from "../src/lib/gstVerify";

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
    ["Ganga Hall", 12, "DORM"],
    ["Shankar Hall", 14, "DORM"],
    ["Parvati Hall", 10, "DORM"],
    ["Deluxe Room", 1, "ROOM"],
  ]);

  // Bunk rules, all in the first hall (Ganga)
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 1 })), ["G1 Lower"], "solo starts a bunk on the lower bed");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 1 })), ["G1 Upper"], "next solo takes the upper above, not a new lower");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 2 })), ["G2 Lower", "G2 Upper"], "a pair shares one bunk");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 3 })), ["G3 Lower", "G3 Upper", "G4 Lower"], "3 = one full bunk + one lower");
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 1 })), ["G4 Upper"], "solo fills the half-used bunk");
  // Ganga has 4 left: a group of 5 goes to the next hall in order (Shankar), kept together
  assert.deepEqual(await labels(await createBooking({ ...base, type: "BEDS", ...stay(d0), bedsCount: 5 })), ["S1 Lower", "S1 Upper", "S2 Lower", "S2 Upper", "S3 Lower"]);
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
  const perHall = (p: string) => all.filter((l) => l.startsWith(p)).length;
  assert.deepEqual([perHall("G"), perHall("S"), perHall("P")], [12, 14, 10], "Ganga 12, Shankar 14, Parvati 10");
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

  // GST: offline checks
  assert.deepEqual(checkGstin(" 27aapfu0939f1zv "), { valid: true, gstin: "27AAPFU0939F1ZV", stateCode: "27", stateName: "Maharashtra" });
  assert.equal(checkGstin("27AAPFU0939F1ZX").valid, false, "wrong check digit");
  assert.equal(checkGstin("00AAPFU0939F1ZV").valid, false, "bad state code");
  assert.equal(checkGstin("27AAPFU0939").valid, false, "too short");
  delete process.env.GST_VERIFY_URL;
  assert.deepEqual(await verifyGstin("27AAPFU0939F1ZV"), { ok: true, gstin: "27AAPFU0939F1ZV", stateCode: "27", stateName: "Maharashtra", status: null, online: false });
  // GST: online lookup per the spec (GET …/tpstatus?gstin=&action=TP, client-id/client-secret headers)
  process.env.GST_VERIFY_URL = "https://gsp.example.invalid/commonapi/v1.0/tpstatus";
  process.env.GST_CLIENT_ID = "cid";
  process.env.GST_CLIENT_SECRET = "csecret";
  let seen = "";
  let reply: unknown = { gstin: "27AAPFU0939F1ZV", stateCode: "27", stateName: "Maharashtra", status: "Active", validGstin: true };
  let httpStatus = 200;
  globalThis.fetch = (async (u: URL, init: RequestInit) => {
    const h = init.headers as Record<string, string>;
    seen = `${init.method} ${u} ${h["client-id"]} ${h["client-secret"]}`;
    return Response.json(reply, { status: httpStatus });
  }) as unknown as typeof fetch;
  const onl = await verifyGstin("27AAPFU0939F1ZV");
  assert.ok(onl.ok && onl.online && onl.status === "Active");
  assert.equal(seen, "GET https://gsp.example.invalid/commonapi/v1.0/tpstatus?gstin=27AAPFU0939F1ZV&action=TP cid csecret");
  reply = { gstin: "27AAPFU0939F1ZV", validGstin: false };
  assert.equal((await verifyGstin("27AAPFU0939F1ZV")).ok, false, "validGstin false");
  reply = { gstin: "27AAPFU0939F1ZV", validGstin: true, status: "Cancelled" };
  assert.equal((await verifyGstin("27AAPFU0939F1ZV")).ok, false, "cancelled GSTIN rejected");
  // Error codes: guest problems reject, setup/outage problems fall back to the offline check
  httpStatus = 400;
  reply = { status_cd: "0", error: { error_cd: "SWEB_9035", message: "Invalid GSTIN / UID" } };
  assert.deepEqual(await verifyGstin("27AAPFU0939F1ZV"), { ok: false, error: "The GST portal says this GSTIN is not valid." });
  reply = { errorCode: "FO8000_CODE", message: "No records found" };
  assert.equal((await verifyGstin("27AAPFU0939F1ZV")).ok, false, "no records");
  for (const code of ["AUT4033", "AUTH103", "TEC1004_CODE", "GEN5001"]) {
    reply = { error: { error_cd: code } };
    const r = await verifyGstin("27AAPFU0939F1ZV");
    assert.ok(r.ok && !r.online, `${code} falls back`);
  }
  httpStatus = 200;
  globalThis.fetch = (async () => { throw new Error("down"); }) as typeof fetch;
  const down = await verifyGstin("27AAPFU0939F1ZV");
  assert.ok(down.ok && !down.online, "provider outage falls back to offline check");
  delete process.env.GST_VERIFY_URL;
  // GST stored on the booking
  const withGst = await createBooking({ ...base, type: "BEDS", ...stay(addDays(d0, 60)), bedsCount: 1, gst: { gstin: "27AAPFU0939F1ZV", name: "Acme Pvt Ltd", state: "Maharashtra", status: "Active", verified: true } });
  assert.ok(withGst.ok && withGst.booking.gstin === "27AAPFU0939F1ZV" && withGst.booking.gstVerified && withGst.booking.gstName === "Acme Pvt Ltd");
  const noGst = await createBooking({ ...base, type: "BEDS", ...stay(addDays(d0, 61)), bedsCount: 1 });
  assert.ok(noGst.ok && noGst.booking.gstin === null && !noGst.booking.gstVerified, "GST is optional");

  // iCal import: whole-hall Airbnb listing for Ganga Hall, feed mocked
  const s1 = addDays(todayIST(), 40), s2 = addDays(todayIST(), 50);
  const ymd = (d: string) => d.replace(/-/g, "");
  let feed = `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:r1@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(s1)}\r\nDTEND;VALUE=DATE:${ymd(addDays(s1, 2))}\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:r2@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(s2)}\r\nDTEND;VALUE=DATE:${ymd(addDays(s2, 1))}\r\nSUMMARY:Reserved\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b1@airbnb.com\r\nDTSTART;VALUE=DATE:${ymd(addDays(s1, 5))}\r\nDTEND;VALUE=DATE:${ymd(addDays(s1, 6))}\r\nSUMMARY:Airbnb (Not available)\r\nEND:VEVENT\r\nEND:VCALENDAR`;
  globalThis.fetch = (async () => new Response(feed)) as typeof fetch;
  const [listing] = await db.insert(schema.channelListings).values({ channel: "AIRBNB", name: "Airbnb Ganga whole", scope: "HALL", hallId: "hall-assi", icalImportUrl: "https://example.invalid/cal.ics" }).returning();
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
  // Export for another whole-hall listing on Ganga shows the imported nights as blocked
  const [other] = await db.insert(schema.channelListings).values({ channel: "BOOKING_COM", name: "BDC Ganga", scope: "HALL", hallId: "hall-assi" }).returning();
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
