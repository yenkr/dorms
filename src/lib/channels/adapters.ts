import "server-only";
import type { ChannelListing } from "@/db/schema";

/**
 * API-based channel adapters push live bed counts to a platform.
 * Platforms that only support iCal (Airbnb, Booking.com without a channel
 * manager, Hostelworld, …) don't need an adapter: they read our export feed.
 */
export type NightlyInventory = { date: string; available: number; total: number }[];

export type PushResult = { status: "OK" | "SKIPPED" | "ERROR"; message: string };

export type ChannelAdapter = {
  label: string;
  isConfigured: () => boolean;
  pushInventory: (listing: ChannelListing, inventory: NightlyInventory) => Promise<PushResult>;
};

/**
 * Goibibo and MakeMyTrip share one partner API (InGo-MMT connectivity).
 * Access is granted to approved properties / channel managers, and the exact
 * request format comes with those credentials. Adjust `body` below to match
 * their spec once you have it; everything else (when to push, what numbers to
 * push, logging) is already wired up.
 */
const ingoMmt: ChannelAdapter = {
  label: "Goibibo / MakeMyTrip (InGo-MMT API)",
  isConfigured: () => !!(process.env.GOIBIBO_API_URL && process.env.GOIBIBO_API_KEY),
  async pushInventory(listing, inventory) {
    if (!this.isConfigured()) return { status: "SKIPPED", message: "API credentials not set (GOIBIBO_API_URL / GOIBIBO_API_KEY)." };
    if (!listing.externalListingId) return { status: "SKIPPED", message: "No external room/listing id saved for this listing." };
    const body = {
      hotelRoomCode: listing.externalListingId,
      inventory: inventory.map((d) => ({ date: d.date, available: d.available })),
    };
    const res = await fetch(process.env.GOIBIBO_API_URL!, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GOIBIBO_API_KEY}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return { status: "ERROR", message: `HTTP ${res.status}: ${(await res.text()).slice(0, 300)}` };
    return { status: "OK", message: `Pushed ${inventory.length} days.` };
  },
};

export const adapters: Partial<Record<string, ChannelAdapter>> = {
  GOIBIBO: ingoMmt,
  MAKEMYTRIP: ingoMmt,
};
