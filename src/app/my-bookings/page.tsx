import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusChip } from "@/components/StatusChip";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { formatDate, formatINR, nightsBetween, nightsLabel } from "@/lib/dates";

export const metadata: Metadata = { title: "My bookings" };

export default function MyBookingsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-4xl font-bold text-dusk">My bookings</h1>
      <Suspense fallback={<div className="card mt-8 h-40 animate-pulse" />}>
        <BookingList />
      </Suspense>
    </div>
  );
}

async function BookingList() {
  const user = await requireUser("/my-bookings");
  const rows = await db
    .select({ b: schema.bookings, hallName: schema.halls.name })
    .from(schema.bookings)
    .leftJoin(schema.halls, eq(schema.halls.id, schema.bookings.hallId))
    .where(eq(schema.bookings.userId, user.id))
    .orderBy(desc(schema.bookings.checkIn));
  if (!rows.length) {
    return (
      <div className="card mt-8 text-center">
        <p>You have no bookings yet.</p>
        <Link href="/book" className="btn-primary mt-4">Book a stay</Link>
      </div>
    );
  }
  return (
    <ul className="mt-8 space-y-4">
      {rows.map(({ b, hallName }) => (
        <li key={b.id}>
          <Link href={`/my-bookings/${b.code}`} className="card flex flex-wrap items-center justify-between gap-4 transition hover:border-saffron/40">
            <div>
              <p className="font-mono text-xs text-ash">{b.code}</p>
              <p className="font-semibold">{b.type === "HALL" ? `Entire ${hallName}` : `${b.bedsCount} bed${b.bedsCount > 1 ? "s" : ""}`}</p>
              <p className="text-sm text-ash">
                {formatDate(b.checkIn)} → {formatDate(b.checkOut)} · {nightsLabel(nightsBetween(b.checkIn, b.checkOut))}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <StatusChip value={b.status} />
              <span className="text-sm font-semibold">{formatINR(b.amount)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
