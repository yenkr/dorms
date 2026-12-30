import type { Metadata } from "next";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { paymentsEnabled } from "@/lib/payments/razorpay";
import { BookingForm } from "./BookingForm";

export const metadata: Metadata = { title: "Book your stay" };

export default function BookPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-4xl font-bold text-dusk">Book your stay</h1>
      <p className="mt-2 text-ash">Pick your dates, choose beds or a whole hall, and confirm.</p>
      <Suspense fallback={<div className="card mt-8 h-96 animate-pulse" />}>
        <BookingSection />
      </Suspense>
    </div>
  );
}

async function BookingSection() {
  const user = await getCurrentUser();
  return (
    <BookingForm
      user={user ? { name: user.name ?? "", email: user.email ?? "" } : null}
      paymentsOnline={paymentsEnabled()}
    />
  );
}
