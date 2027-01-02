import Link from "next/link";
import { GhatSkyline } from "@/components/GhatSkyline";
import { deluxeRoom, dormHalls, halls, site } from "@/config/site";
import { formatINR } from "@/lib/dates";

const totalBeds = dormHalls.reduce((s, h) => s + h.beds, 0);
const fromPrice = Math.min(...dormHalls.map((h) => h.bedPrice));

const ways = [
  {
    title: "Solo traveller",
    body: "One bunk bed in a shared hall. Meet fellow travellers, pilgrims and backpackers.",
    price: `${formatINR(fromPrice)} / night`,
    href: "/book?mode=solo",
  },
  {
    title: "Small group",
    body: "Pick 2 or more beds. Pairs share a bunk (Lower + Upper bed) and your group stays in one hall whenever possible.",
    price: `${formatINR(fromPrice)} / bed / night`,
    href: "/book?mode=group",
  },
  {
    title: "Entire hall",
    body: `Book a private hall of ${dormHalls.map((h) => h.beds).join(", ")} beds for yatras, school trips or weddings.`,
    price: `from ${formatINR(Math.min(...dormHalls.map((h) => h.hallPrice)))} / night`,
    href: "/book?mode=hall",
  },
  ...(deluxeRoom
    ? [
        {
          title: "Deluxe room",
          body: `A private room with a double bed for up to ${deluxeRoom.maxGuests ?? 4} adults.`,
          price: `${formatINR(deluxeRoom.hallPrice)} / night`,
          href: "/book?mode=deluxe",
        },
      ]
    : []),
];

const amenities = [
  ["Clean linen & lockers", "Fresh sheets, blanket and a personal locker for every bed."],
  ["Hot water", "Round-the-clock hot water in shared bathrooms."],
  ["Wi-Fi & charging", "Free Wi-Fi and a charging point at every bed."],
  ["Near the ghats", "Easy reach of the riverfront, evening aarti and old-city lanes."],
  ["Group friendly", "Halls sized for yatra groups, schools and families."],
  ["Help desk", "Local tips, boat rides and travel help from our team."],
];

export default function Home() {
  return (
    <>
      <section className="sky-evening relative isolate overflow-hidden">
        <div className="mx-auto max-w-6xl px-4 pt-20 pb-64 text-center sm:pt-28 sm:pb-80">
          <p className="text-sm text-turmeric">
            <span lang="hi" className="text-base">काशी</span>
            <span className="tracking-[0.3em] uppercase"> · {site.city}</span>
          </p>
          <h1 className="mx-auto mt-4 max-w-3xl text-4xl leading-tight font-bold text-white drop-shadow sm:text-6xl">
            Stay where the evening aarti glows
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-cream/90">
            {totalBeds} bunk beds across {dormHalls.length} halls{deluxeRoom ? ", plus a private Deluxe room" : ""}. Come alone, bring your friends, or take a whole hall.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/book" className="btn-primary px-7 py-3 text-base">Check availability</Link>
            <Link href="/book?mode=hall" className="btn border border-white/50 px-7 py-3 text-base text-white hover:bg-white/10">
              Book a whole hall
            </Link>
          </div>
        </div>
        <GhatSkyline className="absolute inset-x-0 bottom-0 -z-10 h-72 w-full sm:h-96" />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="text-center text-3xl font-bold text-dusk sm:text-4xl">{ways.length === 4 ? "Four" : "Three"} simple ways to stay</h2>
        <p className="mt-3 text-center text-ash">Choose what suits you. Prices are per night.</p>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {ways.map((w) => (
            <Link key={w.title} href={w.href} className="card group transition hover:-translate-y-1 hover:border-saffron/40 hover:shadow-lg">
              <h3 className="text-2xl text-ink">{w.title}</h3>
              <p className="mt-2 text-sm text-ash">{w.body}</p>
              <p className="mt-5 font-semibold text-saffron-dark">{w.price}</p>
              <span className="mt-4 inline-block text-sm font-semibold text-dusk group-hover:underline">Book →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-gradient-to-b from-cream/60 to-sand">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-center text-3xl font-bold text-dusk sm:text-4xl">Our halls &amp; room</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {halls.map((h, i) => (
              <div key={h.id} className="card overflow-hidden p-0">
                <div
                  className="flex h-36 items-end p-5"
                  style={{ background: ["linear-gradient(135deg,#e8731a,#8b2e3c)", "linear-gradient(135deg,#f4a300,#e8731a)", "linear-gradient(135deg,#8b2e3c,#2a1736)", "linear-gradient(135deg,#b8862b,#6b4a12)"][i % 4] }}
                >
                  <span className="font-display text-3xl font-bold text-white">{h.kind === "ROOM" ? `Up to ${h.maxGuests} adults` : `${h.beds} beds`}</span>
                </div>
                <div className="p-6">
                  <h3 className="text-xl">{h.name}</h3>
                  <p className="mt-2 text-sm text-ash">{h.description}</p>
                  <div className="mt-4 flex justify-between text-sm">
                    {h.kind === "ROOM" ? (
                      <span>Room: <b>{formatINR(h.hallPrice)}</b> / night</span>
                    ) : (
                      <>
                        <span>Bed: <b>{formatINR(h.bedPrice)}</b></span>
                        <span>Whole hall: <b>{formatINR(h.hallPrice)}</b></span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="text-center text-3xl font-bold text-dusk sm:text-4xl">What every stay includes</h2>
        <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {amenities.map(([t, b]) => (
            <div key={t} className="flex gap-4">
              <span className="mt-1 h-3 w-3 shrink-0 rounded-full bg-marigold diya-glow" />
              <div>
                <p className="font-semibold">{t}</p>
                <p className="text-sm text-ash">{b}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="sky-evening">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-16 text-center">
          <h2 className="text-3xl font-bold text-white sm:text-4xl">Planning a group yatra?</h2>
          <p className="max-w-xl text-cream/90">
            Book the {Math.max(...dormHalls.map((h) => h.beds))}-bed {dormHalls.reduce((a, b) => (b.beds > a.beds ? b : a)).name} or combine halls for larger groups. Sign in with Google and confirm in under a minute.
          </p>
          <Link href="/book?mode=hall" className="btn bg-white px-7 py-3 text-dusk hover:bg-cream">See hall availability</Link>
        </div>
      </section>
    </>
  );
}
