/**
 * Property-wide configuration. Edit this file to change names, contact
 * details, prices and the hall layout. Hall/bed changes take effect after
 * re-running `npm run db:seed` (existing beds and bookings are kept).
 */

export const site = {
  name: "Jhanvi Dorms",
  tagline: "Sunset-coloured dorm stays by the ghats of Varanasi",
  city: "Varanasi, Uttar Pradesh",
  // TODO: replace with the real address, phone and email.
  address: "Add your street address, Varanasi, Uttar Pradesh 221001",
  phone: "+91 00000 00000",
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
  beds: number;
  /** Price per bed per night, in rupees. */
  bedPrice: number;
  /** Price for the entire hall per night, in rupees. */
  hallPrice: number;
  description: string;
};

/**
 * Hall layout. NOTE: 14 + 12 + 11 = 37 beds. If the property has 35 beds in
 * total, adjust the counts here before seeding.
 */
export const halls: HallConfig[] = [
  {
    id: "hall-ganga",
    name: "Ganga Hall",
    beds: 14,
    bedPrice: 499,
    hallPrice: 6299,
    description: "Our largest hall, ideal for school trips, yatra groups and big friend circles.",
  },
  {
    id: "hall-assi",
    name: "Assi Hall",
    beds: 12,
    bedPrice: 499,
    hallPrice: 5399,
    description: "A bright mid-size hall for family groups and workshops.",
  },
  {
    id: "hall-manikarnika",
    name: "Manikarnika Hall",
    beds: 11,
    bedPrice: 499,
    hallPrice: 4949,
    description: "Cosy and quiet, great for small groups or solo travellers.",
  },
];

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
