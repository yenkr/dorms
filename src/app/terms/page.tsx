import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/config/site";

export const metadata: Metadata = { title: "Terms & conditions" };

export default function TermsPage() {
  return (
    <article className="prose-policy mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl font-bold text-dusk">Terms &amp; conditions</h1>
      <p className="mt-3 text-ash">By booking with {site.name} you agree to the terms below.</p>

      <h2>1. Bookings</h2>
      <ul>
        <li>You need a Google account to book on this website. The person booking must be at least 18 years old and is responsible for every guest in the booking.</li>
        <li>Dorm beds are bunk beds in shared halls: each bunk has a Lower bed and an Upper bed, and your booking shows which you have (for example &ldquo;G1 Lower&rdquo;). Beds are assigned by us: pairs in a group share a bunk, and groups are kept together in one hall when availability allows. Lower or upper beds cannot be guaranteed.</li>
        <li>The Deluxe Room is a private room with a double bed for up to 4 adults. The number of guests must not exceed the number booked.</li>
        <li>An entire-hall booking gives your group exclusive use of that hall’s beds. Bathrooms and common areas may be shared.</li>
        <li>The number of guests must not exceed the number of beds booked.</li>
      </ul>

      <h2>2. Check-in &amp; check-out</h2>
      <ul>
        <li>Check-in from {site.checkInTime}; check-out by {site.checkOutTime}. Early check-in and late check-out depend on availability and may be charged.</li>
        <li>Every guest must show a valid government photo ID at check-in (Aadhaar, passport, driving licence or voter ID).</li>
        <li>Foreign nationals must present a passport with a valid visa. As required by law, their details are registered with the authorities (Form C).</li>
        <li>We may refuse check-in without valid ID, and such cases are treated as a no-show.</li>
      </ul>

      <h2>3. Payment</h2>
      <ul>
        <li>Prices are per night in Indian Rupees and are shown before you confirm.</li>
        <li>Unless online payment is offered at checkout, the full amount is payable at the property on arrival.</li>
        <li>When paying online, an unpaid booking is held for {site.pendingHoldMinutes} minutes, then released.</li>
      </ul>

      <h2>4. Cancellation</h2>
      <p>
        See our <Link href="/cancellation-policy" className="text-saffron-dark underline">cancellation &amp; refund policy</Link>.
      </p>

      <h2>5. House rules</h2>
      <ul>
        <li>Respect fellow guests: quiet hours are 10:00 PM to 6:00 AM.</li>
        <li>No smoking, drugs or illegal substances on the premises.</li>
        <li>Outside visitors are not allowed in the halls.</li>
        <li>Guests are responsible for their belongings. Please use the lockers provided; we are not liable for loss of unattended items.</li>
        <li>Damage to property will be charged at repair or replacement cost.</li>
        <li>We may ask guests who break these rules to leave without a refund.</li>
      </ul>

      <h2>6. Your information</h2>
      <p>
        We store your name, email, profile photo (from Google), phone number and booking details to manage your stay and to meet legal guest-registration
        requirements. We do not sell your data. If you booked through another platform, your details are shared with us by that platform.
      </p>

      <h2>7. Contact</h2>
      <p>
        {site.name}, {site.address} (<a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="text-saffron-dark underline">map</a>). Phone{" "}
        <a href={site.phoneHref} className="text-saffron-dark underline">{site.phone}</a>, email <a href={`mailto:${site.email}`} className="text-saffron-dark underline">{site.email}</a>.
      </p>
    </article>
  );
}
