import Image from "next/image";
import Link from "next/link";
import { ADMIN_BASE } from "@/config/admin"; // TEMPORARY: demo admin link
import { site } from "@/config/site";

export function Footer() {
  return (
    <footer className="bg-night text-cream/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-3">
        <div>
          <Image src="/brand/logo-full-transparent.png" alt={`${site.name} logo`} width={140} height={131} className="h-auto w-36" />
          <p className="mt-3 font-display text-xl text-turmeric">{site.name}</p>
          <p className="mt-1 text-sm">{site.tagline}.</p>
        </div>
        <div className="text-sm">
          <p className="mb-2 font-semibold text-turmeric">Visit</p>
          <p>{site.address}</p>
          <p className="mt-1">{site.phone}</p>
          <p>{site.email}</p>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <p className="mb-1 font-semibold text-turmeric">Information</p>
          <Link href="/book" className="hover:text-turmeric">Book a stay</Link>
          <Link href="/terms" className="hover:text-turmeric">Terms &amp; conditions</Link>
          <Link href="/cancellation-policy" className="hover:text-turmeric">Cancellation &amp; refund policy</Link>
          <Link href="/my-bookings" className="hover:text-turmeric">My bookings</Link>
          {/* TEMPORARY: admin entry for the client demo. Remove this link (and the ADMIN_BASE import) after the demo. */}
          <Link
            href={ADMIN_BASE}
            prefetch={false}
            className="mt-3 inline-flex w-fit items-center rounded-full border border-turmeric/60 px-4 py-1.5 text-xs font-semibold text-turmeric hover:bg-turmeric hover:text-night"
          >
            Admin
          </Link>
        </div>
      </div>
      <p className="border-t border-white/10 py-4 text-center text-xs text-cream/50">
        Check-in {site.checkInTime} · Check-out {site.checkOutTime} · {site.city}
      </p>
    </footer>
  );
}
