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
          <a
            href={site.mapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-start gap-2 hover:text-turmeric"
            aria-label={`Open ${site.name} in Google Maps: ${site.address}`}
          >
            <MapPinIcon className="mt-0.5 h-5 w-5 shrink-0 text-turmeric" />
            <span>
              {site.address}
              <span className="mt-1 block text-xs font-semibold text-turmeric group-hover:underline">Open in Google Maps →</span>
            </span>
          </a>
          <a href={site.phoneHref} className="mt-3 flex items-center gap-2 hover:text-turmeric">
            <PhoneIcon className="h-5 w-5 shrink-0 p-0.5 text-turmeric" />
            {site.phone}
          </a>
          <a href={`mailto:${site.email}`} className="mt-1 block pl-7 hover:text-turmeric">{site.email}</a>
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

function MapPinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
    </svg>
  );
}
