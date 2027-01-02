/**
 * Property-wide configuration. Edit this file to change names, contact
 * details, prices and the hall layout. Hall/bed changes take effect after
 * re-running `npm run db:seed` (existing beds and bookings are kept).
 */

export const site = {
  name: "Jhanvi Dormitory",
  tagline: "Dormitory stays by the ghats of Varanasi",
  city: "Varanasi, Uttar Pradesh",
  address:
    "C 27/277-A-1-S, First Floor, Das Nagar Colony More, Maldahiya, Lahurabir Rd, near Kashi Anathalaya, Luhurabeer Maldhaya, Varanasi, Uttar Pradesh 221002",
  /** Opens the property in Google Maps (works in the Maps app on phones too). */
  mapUrl:
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent("C 27/277-A-1-S, Das Nagar Colony, Maldahiya, Lahurabir Rd, near Kashi Anathalaya, Varanasi, Uttar Pradesh 221002"),
  phone: "08601800100",
  /** For tel: links. */
  phoneHref: "tel:+918601800100",
  // TODO: replace with the real email.
  email: "hello@example.com",
  checkInTime: "12:00 PM",
  checkOutTime: "10:00 AM",
  currency: "INR",
  /** Hold time for unpaid online bookings once Razorpay is switched on. */
  pendingHoldMinutes: 30,
  /** Longest stay a guest can book online. */
  maxNights: 30,
  /** How far ahead guests can book. */
  bookingWindowDays: 365,
};

export type HallConfig = {
  id: string;
  name: string;
  /** Letter(s) in front of bed labels, e.g. "G" → "G1 Lower". */
  prefix: string;
  /** DORM: shared hall of bunk beds. ROOM: private room booked as a whole. */
  kind: "DORM" | "ROOM";
  /** DORM: number of beds (must be even: every bunk has a lower and an upper bed). ROOM: 1. */
  beds: number;
  /** ROOM only: most guests allowed. */
  maxGuests?: number;
  /** Price per bed per night, in rupees (dorms). */
  bedPrice: number;
  /** Price for the entire hall / room per night, in rupees. */
  hallPrice: number;
  description: string;
};

/**
 * Layout, in allocation order: bed bookings fill the first hall before the
 * next one (12 → 14 → 10 = 36 bunk beds), then the Deluxe Room is separate.
 *
 * `id` is the permanent database key that bookings point to. Never change an
 * id once the site is live; rename a hall by changing `name` (and `prefix`).
 * The ids below date from earlier hall names and are kept on purpose.
 */
export const halls: HallConfig[] = [
  {
    id: "hall-assi",
    name: "Ganga Hall",
    prefix: "G",
    kind: "DORM",
    beds: 12,
    bedPrice: 499,
    hallPrice: 5399,
    description: "6 bunk beds. Our first-choice hall for solo travellers and small groups.",
  },
  {
    id: "hall-ganga",
    name: "Shankar Hall",
    prefix: "S",
    kind: "DORM",
    beds: 14,
    bedPrice: 499,
    hallPrice: 6299,
    description: "7 bunk beds. Our largest hall, ideal for yatra groups and school trips.",
  },
  {
    id: "hall-manikarnika",
    name: "Parvati Hall",
    prefix: "P",
    kind: "DORM",
    beds: 10,
    bedPrice: 499,
    hallPrice: 4499,
    description: "5 bunk beds. Cosy and quiet, great for a private group.",
  },
  {
    id: "room-deluxe",
    name: "Deluxe Room",
    prefix: "D",
    kind: "ROOM",
    beds: 1,
    maxGuests: 4,
    bedPrice: 0,
    hallPrice: 2499,
    description: "Private room with a double bed for up to 4 adults.",
  },
];

export const dormHalls = halls.filter((h) => h.kind === "DORM");
export const deluxeRoom = halls.find((h) => h.kind === "ROOM");

export const BOOKING_SOURCES = [
  "WEBSITE",
  "ADMIN",
  "WALKIN",
  "GOIBIBO",
  "MAKEMYTRIP",
  "AIRBNB",
  "BOOKING_COM",
  "HOSTELWORLD",
  "OTHER",
] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

export const sourceLabels: Record<BookingSource, string> = {
  WEBSITE: "Website",
  ADMIN: "Admin",
  WALKIN: "Walk-in",
  GOIBIBO: "Goibibo",
  MAKEMYTRIP: "MakeMyTrip",
  AIRBNB: "Airbnb",
  BOOKING_COM: "Booking.com",
  HOSTELWORLD: "Hostelworld",
  OTHER: "Other",
};
