import type { Metadata } from "next";
import { site } from "@/config/site";

export const metadata: Metadata = { title: "Cancellation & refund policy" };

export default function CancellationPolicyPage() {
  return (
    <article className="prose-policy mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl font-bold text-dusk">Cancellation &amp; refund policy</h1>
      <p className="mt-3 text-ash">Applies to bookings made directly on this website. Times are counted to {site.checkInTime} IST on the check-in date.</p>

      <h2>Bed bookings (solo &amp; small groups) and the Deluxe Room</h2>
      <table>
        <thead><tr><th>When you cancel</th><th>Refund</th></tr></thead>
        <tbody>
          <tr><td>48 hours or more before check-in</td><td>100%</td></tr>
          <tr><td>24 to 48 hours before check-in</td><td>50%</td></tr>
          <tr><td>Less than 24 hours before check-in, or no-show</td><td>No refund</td></tr>
        </tbody>
      </table>

      <h2>Entire-hall bookings</h2>
      <table>
        <thead><tr><th>When you cancel</th><th>Refund</th></tr></thead>
        <tbody>
          <tr><td>7 days or more before check-in</td><td>100%</td></tr>
          <tr><td>3 to 7 days before check-in</td><td>50%</td></tr>
          <tr><td>Less than 3 days before check-in, or no-show</td><td>No refund</td></tr>
        </tbody>
      </table>

      <h2>How to cancel</h2>
      <ul>
        <li>Sign in, open <b>My bookings</b>, choose the booking and press <b>Cancel booking</b>. The page shows the refund that applies.</li>
        <li>You can also write to <a href={`mailto:${site.email}`} className="text-saffron-dark underline">{site.email}</a> or call <a href={site.phoneHref} className="text-saffron-dark underline">{site.phone}</a> with your booking code.</li>
      </ul>

      <h2>Refunds</h2>
      <ul>
        <li>Refunds go back to the original payment method, usually within 5–7 working days of cancellation.</li>
        <li>For pay-at-property bookings nothing has been charged, so there is nothing to refund.</li>
        <li>Early departure: nights not stayed after check-in are not refundable.</li>
      </ul>

      <h2>Bookings through other platforms</h2>
      <p>Bookings made on Goibibo, MakeMyTrip, Airbnb, Booking.com or any other platform follow that platform’s cancellation policy. Please cancel through the same platform.</p>

      <h2>Cancellation by us</h2>
      <p>In the rare event we must cancel (for example, flooding or an official order), you will receive a full refund or, if you prefer, alternative dates.</p>
    </article>
  );
}
