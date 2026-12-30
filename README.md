# Jhanvi Dorms

Booking website and admin panel for a dorm stay in Varanasi. Guests can book a single bed, a group of beds, or an entire hall. Admins see occupancy for every bed and night, manage bookings by hand, and keep outside platforms (Airbnb, Booking.com, Goibibo/MakeMyTrip, Hostelworld…) in sync.

**Stack:** Next.js 16 (App Router, Cache Components) · Tailwind CSS 4 · NextAuth (Google sign-in) · Drizzle ORM on libSQL (SQLite file locally, [Turso](https://turso.tech) in production).

## Quick start

```bash
npm install
cp .env.example .env.local        # then fill in the values (see below)
npx drizzle-kit push              # create tables
npm run db:seed                   # create halls and beds from src/config/site.ts
npm run dev                       # http://localhost:3000
```

### Google sign-in

1. Go to [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials) and create an **OAuth client ID** of type *Web application*.
2. Authorised redirect URI: `http://localhost:3000/api/auth/callback/google` (add your live domain's version too).
3. Put the client ID and secret in `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. Set `NEXTAUTH_SECRET` (`openssl rand -base64 32`).

Every Google sign-in is saved in the `users` table (name, email, photo, Google id, last sign-in). The phone number is saved at first booking.

### Admin access

Add your Google email(s) to `ADMIN_EMAILS` (comma-separated), then sign in. The **Admin panel** link appears in your profile menu. Admins can promote other users under *Admin → Registered users*.

The admin panel lives at a secret address set in [`src/config/admin.ts`](src/config/admin.ts); `/admin` is a normal 404, and signed-in non-admins also get a 404 there. Bookmark it. To change it, rename the `src/app/<slug>` folder and find-and-replace the old slug in `src/`.

## Database

Locally, all data (users, bookings, beds, channel listings, sync logs, payments) is in the SQLite file **`local.db`** in the project root. It is git-ignored.

- **Browse and edit:** `npm run db:studio`, then open https://local.drizzle.studio
- **Back up:** stop the dev server and copy `local.db`.
- **Production (Turso):** use the Turso dashboard or `turso db shell <name>`; `npm run db:studio` also works when `DATABASE_URL`/`DATABASE_AUTH_TOKEN` point at Turso.

Change bookings through the admin panel rather than editing tables by hand: it re-checks bed clashes and updates the channels.

## What's where

| Page | Path |
|---|---|
| Home | `/` |
| Booking (solo / small group / entire hall) | `/book` |
| Terms & conditions | `/terms` |
| Cancellation & refund policy | `/cancellation-policy` |
| Guest's bookings, cancel | `/my-bookings` |
| Admin panel (secret address, see below) | `ADMIN_BASE` in `src/config/admin.ts` |

**Property details** (name, address, phone, check-in times, hall layout, starting prices) live in [`src/config/site.ts`](src/config/site.ts). After changing halls or beds, run `npm run db:seed` again. It is safe to re-run: removed beds are switched off, never deleted. Prices can also be edited in the admin panel.

## Channel sync (Airbnb, Goibibo, …)

Each listing you have on another platform is added under **Admin → Channels**. A listing either sells *single beds* or an *entire hall*.

- **Our availability → platform (iCal export).** Every listing gets a private export URL. Paste it into the platform's *import calendar / sync calendar* setting. When a bed or hall is booked anywhere, those dates close on that platform the next time it reads the feed. Airbnb reads it every few hours.
- **Platform bookings → us (iCal import).** Paste the platform's own iCal *export* link into *Import URL*. Reservations are imported as bookings (beds assigned automatically). Reservations cancelled on the platform get cancelled here, and clashes are flagged as **OVERBOOKING** on the dashboard.
- **API push (Goibibo / MakeMyTrip).** Their connectivity API is only open to approved partners. Once you have credentials, set `GOIBIBO_API_URL` and `GOIBIBO_API_KEY`, then adjust the request body in [`src/lib/channels/adapters.ts`](src/lib/channels/adapters.ts) to match their spec. Live bed counts are already pushed after every booking change. Other API channels can be added to the same file.

**Scheduled sync:** call `GET /api/cron/sync` with header `Authorization: Bearer $CRON_SECRET` every 10–15 minutes. Use Vercel Cron on a paid plan, or any free scheduler such as cron-job.org. The *Sync now* button does the same on demand.

> iCal sync is not instant: platforms poll on their own schedule (often 1–3 hours), so a last-minute double booking is still possible. For instant two-way sync on many platforms, connect a channel manager (e.g. eZee, STAAH, Djubo). It plugs into the same adapter file.

## Payments (Razorpay)

Razorpay is built in but switched off. Until it's switched on, bookings are confirmed as *pay at property*. To switch it on, set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`. Then:

- A new website booking is created as *pending*, a Razorpay order is made, and the guest pays from their booking page.
- Payment is verified by signature (`/api/payments/razorpay/verify`). The webhook `/api/payments/razorpay/webhook` (subscribe to `payment.captured`) is the backup.
- Unpaid bookings release their beds after 30 minutes (`pendingHoldMinutes` in the config).

Refunds are not automated yet. The refund % shown to guests follows the cancellation policy (`refundPercent` in `src/lib/bookings.ts`).

## Deploying

Works on any Node host (Vercel, Railway, a VPS). A plain SQLite file does not persist on serverless hosts, so create a Turso database and set `DATABASE_URL=libsql://…` and `DATABASE_AUTH_TOKEN`, then run `npx drizzle-kit push` and `npm run db:seed` against it. Set `NEXTAUTH_URL` to the live URL. The iCal export links use it.

## Checks

```bash
npm run typecheck
npm run lint
npm run test:logic   # booking/availability/sync logic against a throwaway DB
```
# dorms
