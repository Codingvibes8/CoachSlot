# CoachSlot

A single-trainer fitness booking app: a mobile-first storefront where clients book (and pay for) sessions without creating an account, plus a private admin console for the trainer.

Built with Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Drizzle ORM + PostgreSQL (Neon), Auth.js, Stripe Checkout, Resend, and Google Calendar.

---

## Features

**Storefront (`/`)**
- Editorial, mobile-first landing page with service menu
- Guest booking — name, email, optional phone and intake notes; no client accounts
- 28-day date strip that honours weekly availability, date overrides, and closure days
- Live slot availability with morning / afternoon / evening grouping
- Free sessions confirmed instantly; paid sessions held for 10 minutes and sent to Stripe Checkout
- Email confirmation with an `.ics` calendar invite and a private manage link

**Manage booking (`/manage/[token]`)**
- Token-only access (crypto-random 32-char token, no login)
- Reschedule to any open slot, or cancel
- Paid bookings refunded automatically when cancelled outside `cancellation_window_hours`
- Status-aware UI (pending, confirmed, cancelled, completed, past)

**Admin (`/admin`)**
- Credentials login (Auth.js, bcrypt, JWT session) with middleware protection
- Dashboard: today's sessions, revenue, pending holds, quick actions
- Services CRUD (duration, price, buffer, location)
- Weekly availability rules + date-specific overrides / blocks
- Settings: trainer profile, timezone, booking window, minimum notice, cancellation policy
- Bookings list with search/filter, manual booking, reschedule, cancel + refund, mark complete
- Google Calendar connection (OAuth) with two-way sync

**Platform**
- All timestamps stored in UTC (`start_time_utc`, `end_time_utc`); availability is generated in the trainer's IANA timezone so DST never shifts or duplicates slots
- Double-booking prevented at the database level with a GiST exclusion constraint on `tstzrange(start_time_utc, blocked_end_utc)`, plus `SELECT … FOR UPDATE` on the settings row inside the booking transaction
- Every API input validated with Zod
- Stripe webhooks with signature verification (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `checkout.session.async_payment_failed`)
- Automatic release of expired 10-minute holds
- Scheduled cron for 24-hour reminders, protected by `CRON_SECRET` (daily on Vercel Hobby, hourly optional)

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15.5 (App Router, React 19, Server Actions) |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4, shadcn-style components on Radix primitives |
| Database | PostgreSQL 17 (Neon) + Drizzle ORM |
| Auth | Auth.js v5 (Credentials, JWT sessions) |
| Payments | Stripe Checkout + webhooks |
| Email | Resend + hand-built `.ics` invites |
| Calendar | Google Calendar API (OAuth 2.0, free/busy + event CRUD) |
| Validation | Zod |

---

## Getting started

### 1. Install

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env.local` and fill in the values.

```bash
# Database
DATABASE_URL="postgresql://user:password@host/db?sslmode=require"

# Auth.js
AUTH_SECRET="<openssl rand -hex 32>"
AUTH_TRUST_HOST="true"
ADMIN_EMAIL="you@example.com"
ADMIN_PASSWORD_HASH="<npm run hash-password -- 'your-password'>"

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Stripe
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# Resend (optional in dev — emails are logged to the console when absent)
RESEND_API_KEY=""
EMAIL_FROM="CoachSlot <bookings@yourdomain.com>"
TRAINER_NOTIFICATION_EMAIL=""

# Cron
CRON_SECRET="<random string>"
# 24 for Vercel Hobby (daily); 1 for an hourly scheduler
CRON_INTERVAL_HOURS="24"

# Google Calendar (optional)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
```

> **bcrypt hashes and dotenv:** bcrypt hashes contain `$`, which `dotenv-expand` interprets as a variable. `npm run hash-password` prints the hash as `base64:…`; paste that form into `.env.local` and `lib/env.ts` decodes it at runtime.

### 3. Create the schema and seed

```bash
npm run db:migrate   # applies drizzle/*.sql + the no-overlap exclusion constraint
npm run db:seed      # trainer settings, 10 weekly windows, 3 services, one sample override
```

### 4. Run

```bash
npm run dev
```

- Storefront: <http://localhost:3000>
- Admin: <http://localhost:3000/admin> (sign in with `ADMIN_EMAIL` / your password)

### Stripe webhooks locally

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

Copy the printed `whsec_…` into `STRIPE_WEBHOOK_SECRET` and restart the dev server. The webhook route verifies the raw signature before doing anything.

### Google Calendar (optional)

1. Create an OAuth 2.0 client (Web application) in Google Cloud Console.
2. Add `http://localhost:3000/api/admin/google/callback` (and the production URL) as an authorised redirect URI.
3. Enable the Google Calendar API and put the client ID/secret in `.env.local`.
4. In **Admin → Settings → Google Calendar**, click **Connect**, approve access, and the refresh token is stored on `trainer_settings`.

When credentials are absent the integration is disabled and the rest of the app works unchanged.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Generate a Drizzle migration from the schema |
| `npm run db:migrate` | Apply migrations (adds the exclusion constraint) |
| `npm run db:seed` | Seed trainer, availability, services |
| `npm run db:studio` | Drizzle Studio |
| `npm run hash-password -- "pw"` | Print a base64-wrapped bcrypt hash |
| `npm run verify` | Availability-engine test suite (regular hours, buffers, overrides, notice, DST) |

---

## Project layout

```
app/
  page.tsx                     storefront
  api/
    availability/              GET slots for a service + date
    bookings/                  POST create, PATCH manage, GET status
    webhooks/stripe/           signed Stripe events
    cron/reminders/            24h reminders + expired-hold cleanup
    admin/availability/        admin slot lookup
    admin/google/              OAuth connect + callback
  admin/
    login/                     credentials sign-in
    (dashboard)/               overview, services, availability, bookings, settings
  checkout/
    success/                   polls booking status
    cancelled/
  manage/[token]/              guest self-service
components/
  site/                        storefront + manage + checkout UI
  admin/                       admin managers and forms
  ui/                          shadcn-style primitives
lib/
  availability.ts              slot engine + slot validation
  bookings.ts                  transactional create/reschedule/cancel/refund
  booking-notifications.ts     email + Google sync orchestration
  schema / validation / time / email / ics / stripe / google-*
drizzle/                       SQL migrations
scripts/                       migrate, seed, hash-password, verify
```

---

## How the hard parts work

### No double bookings

`POST /api/bookings` and `PATCH /api/bookings/[token]` run inside a transaction that:

1. `SELECT … FOR UPDATE` on the singleton `trainer_settings` row (serialises competing writes), and
2. re-validates the slot against live availability, then
3. inserts/updates the booking.

As a final backstop the database has:

```sql
ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (
    tstzrange(start_time_utc, blocked_end_utc) WITH &&
  )
  WHERE (status IN ('PENDING', 'CONFIRMED'));
```

`blocked_end_utc` is the session end plus the service buffer, so buffers are enforced too. A losing concurrent request gets `409 Conflict` and a `SLOT_UNAVAILABLE` code; the UI refreshes the slot list.

### DST-safe slots

Slots are generated by stepping real instants from local midnight and validating each local wall-clock window, rather than constructing local times that may not exist. On spring-forward days the skipped hour produces no slots; on fall-back days repeated labels are de-duplicated. `npm run verify` asserts both cases (e.g. 17 slots instead of 21 on a 6-hour, 60-minute window across the spring transition).

### Paid bookings and holds

1. `POST /api/bookings` creates a `PENDING` booking with `hold_expires_at = now + 10 min` and a Stripe Checkout session.
2. The Stripe webhook on `checkout.session.completed` re-claims the slot in a transaction, marks the booking `CONFIRMED`, clears the hold, and sends the confirmation email.
3. `checkout.session.expired`, `async_payment_failed`, or a late payment after the hold was released cancels the booking and refunds if money was captured.
4. Expired holds are released inside every booking transaction (and swept by the cron), so an abandoned checkout never blocks a slot for long. Stripe's minimum Checkout expiry is 30 minutes, so the app enforces the 10-minute hold itself.

### Reminders

`GET /api/cron/reminders` requires `Authorization: Bearer $CRON_SECRET` (or `x-cron-secret`), releases expired holds, then emails confirmed, unreminded bookings due around 24 hours out.

The due window is `24h ± CRON_INTERVAL_HOURS / 2`, so the same route adapts to any scheduler cadence:

- **Vercel Hobby** (daily): `CRON_INTERVAL_HOURS=24` → reminders 12–36 hours before the session. `vercel.json` uses `0 15 * * *` because Hobby only permits daily cron expressions.
- **Vercel Pro or an external scheduler** (hourly): set `CRON_INTERVAL_HOURS=1` and schedule `0 * * * *` → reminders 23.5–24.5 hours before.

The `reminder_sent_at` guard makes repeated or overlapping runs idempotent.

---

## Verified behaviour

- `npx tsc --noEmit` and `npm run build` pass.
- Availability engine tests pass: weekly windows, buffers, blocked overrides, custom hours, minimum notice, spring-forward and fall-back days.
- API checks against a live server:
  - `GET /api/availability` returns the expected counts for regular, override and DST dates (`2026-12-16` → 26, `2026-12-23` override → 9, `2027-03-14` → 17 with no 2 AM, `2027-11-07` → 21 with both offsets).
  - Free booking → `201 CONFIRMED`; duplicate attempt → `409 SLOT_UNAVAILABLE`.
  - Reschedule → `200`, old slot reopens; cancel → `200`, slot reopens; repeat cancel is idempotent.
  - Paid booking → `201 PENDING` + Checkout URL; signed `checkout.session.completed` → `CONFIRMED`; invalid signature → `400`; `checkout.session.expired` → `CANCELLED (payment-failed)`.
  - Cron: unauthenticated → `401`, authenticated → releases expired holds and sends due reminders.
- Admin pages return `200` when authenticated and `302` to `/admin/login` when not.
- Admin flows driven end-to-end in a headless browser: create a service (price persisted), delete it, change the cancellation window (persisted, then restored), and create a manual booking that appears in the list.

---

## Deployment notes

- Set `NEXT_PUBLIC_APP_URL` to the public origin so manage links and Stripe return URLs are absolute.
- Add the production Stripe webhook endpoint (`/api/webhooks/stripe`) and its signing secret.
- Run `npm run db:migrate` against the production database.
- Provide `CRON_SECRET` and schedule `/api/cron/reminders`. Vercel Hobby only allows daily crons, so the included `vercel.json` runs `0 15 * * *` with `CRON_INTERVAL_HOURS=24`. On Pro (or an external scheduler), switch to `0 * * * *` and set `CRON_INTERVAL_HOURS=1` for precise 24-hour reminders.
- Google OAuth redirect URIs must include the production callback URL.
- `.env.local` is git-ignored; never commit real secrets.
