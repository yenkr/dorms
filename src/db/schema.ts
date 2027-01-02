import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name"),
  image: text("image"),
  phone: text("phone"),
  role: text("role", { enum: ["USER", "ADMIN"] }).notNull().default("USER"),
  googleId: text("google_id"),
  createdAt: createdAt(),
  lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
});

export const halls = sqliteTable("halls", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  bedPrice: integer("bed_price").notNull(),
  hallPrice: integer("hall_price").notNull(),
  kind: text("kind", { enum: ["DORM", "ROOM"] }).notNull().default("DORM"),
  maxGuests: integer("max_guests"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const beds = sqliteTable("beds", {
  id: text("id").primaryKey(),
  hallId: text("hall_id")
    .notNull()
    .references(() => halls.id),
  label: text("label").notNull(),
  /** Bunk number within the hall (two beds per bunk). Null for a room's double bed. */
  bunk: integer("bunk"),
  tier: text("tier", { enum: ["LOWER", "UPPER", "DOUBLE"] }),
  sortOrder: integer("sort_order").notNull().default(0),
  /** Inactive beds (repairs etc.) are never offered to guests or channels. */
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const BOOKING_STATUSES = ["PENDING", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["UNPAID", "PAY_AT_PROPERTY", "PAID", "REFUNDED"] as const;

export const bookings = sqliteTable(
  "bookings",
  {
    id: id(),
    code: text("code").notNull().unique(),
    userId: text("user_id").references(() => users.id),
    guestName: text("guest_name").notNull(),
    guestEmail: text("guest_email"),
    guestPhone: text("guest_phone"),
    /** BEDS: dorm beds. HALL: an entire dorm hall. ROOM: a private room (Deluxe). */
    type: text("type", { enum: ["BEDS", "HALL", "ROOM"] }).notNull(),
    hallId: text("hall_id").references(() => halls.id),
    /** YYYY-MM-DD, first night. */
    checkIn: text("check_in").notNull(),
    /** YYYY-MM-DD, departure day (not a night). */
    checkOut: text("check_out").notNull(),
    bedsCount: integer("beds_count").notNull(),
    guests: integer("guests").notNull().default(1),
    source: text("source").notNull().default("WEBSITE"),
    externalRef: text("external_ref"),
    channelListingId: text("channel_listing_id"),
    status: text("status", { enum: BOOKING_STATUSES }).notNull().default("CONFIRMED"),
    paymentStatus: text("payment_status", { enum: PAYMENT_STATUSES }).notNull().default("PAY_AT_PROPERTY"),
    /** Total in rupees. */
    amount: integer("amount").notNull().default(0),
    notes: text("notes"),
    /** Optional GST details for a business invoice. */
    gstin: text("gstin"),
    gstName: text("gst_name"),
    gstState: text("gst_state"),
    /** Status from the GST portal (e.g. "Active"); null when only checked offline. */
    gstStatus: text("gst_status"),
    /**
     * True when the GST portal confirmed the GSTIN; false/null = format/check digit only.
     * Nullable on purpose: drizzle-kit plans "delete from bookings" when adding a
     * NOT NULL boolean column to a table with rows.
     */
    gstVerified: integer("gst_verified", { mode: "boolean" }).default(false),
    createdAt: createdAt(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => [
    index("bookings_dates_idx").on(t.checkIn, t.checkOut),
    uniqueIndex("bookings_external_idx").on(t.source, t.externalRef),
  ],
);

export const bookingBeds = sqliteTable(
  "booking_beds",
  {
    bookingId: text("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    bedId: text("bed_id")
      .notNull()
      .references(() => beds.id),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.bedId] }), index("booking_beds_bed_idx").on(t.bedId)],
);

/**
 * One listing on an outside platform. scope=HALL: the listing sells a whole
 * hall. scope=BED: the listing sells single beds (counts are pushed via API;
 * an iCal feed can only say "sold out").
 */
export const channelListings = sqliteTable("channel_listings", {
  id: id(),
  channel: text("channel").notNull(),
  name: text("name").notNull(),
  scope: text("scope", { enum: ["HALL", "BED"] }).notNull(),
  hallId: text("hall_id").references(() => halls.id),
  /** Calendar URL the platform gives us (we import their bookings). */
  icalImportUrl: text("ical_import_url"),
  /** The platform's own listing / room id for API pushes. */
  externalListingId: text("external_listing_id"),
  /** Secret in our export URL so only the platform can read it. */
  exportToken: text("export_token")
    .notNull()
    .$defaultFn(() => crypto.randomUUID().replace(/-/g, "")),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  lastSyncedAt: integer("last_synced_at", { mode: "timestamp" }),
  lastSyncStatus: text("last_sync_status"),
  createdAt: createdAt(),
});

export const syncLogs = sqliteTable("sync_logs", {
  id: id(),
  channel: text("channel").notNull(),
  listingId: text("listing_id"),
  direction: text("direction", { enum: ["PUSH", "PULL", "EXPORT"] }).notNull(),
  status: text("status", { enum: ["OK", "SKIPPED", "ERROR"] }).notNull(),
  message: text("message").notNull(),
  createdAt: createdAt(),
});

export const payments = sqliteTable("payments", {
  id: id(),
  bookingId: text("booking_id")
    .notNull()
    .references(() => bookings.id),
  provider: text("provider").notNull().default("razorpay"),
  providerOrderId: text("provider_order_id").unique(),
  providerPaymentId: text("provider_payment_id"),
  amount: integer("amount").notNull(),
  status: text("status", { enum: ["CREATED", "PAID", "FAILED", "REFUNDED"] }).notNull().default("CREATED"),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type Hall = typeof halls.$inferSelect;
export type Bed = typeof beds.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type ChannelListing = typeof channelListings.$inferSelect;
