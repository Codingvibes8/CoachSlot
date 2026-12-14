import { timingSafeEqual } from "node:crypto";

import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { NextResponse } from "next/server";

import { releaseExpiredHolds } from "@/lib/bookings";
import { sendConfirmationForBooking } from "@/lib/booking-notifications";
import { db } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Cron: releases stale 10-minute checkout holds and emails reminders for
 * confirmed sessions due in ~24 hours.
 *
 * The due window is `24h ± CRON_INTERVAL_HOURS / 2`, so it adapts to the
 * scheduler cadence:
 *   - daily (Vercel Hobby)     → reminders 12–36 hours before the session
 *   - hourly (Pro / external)  → reminders 23.5–24.5 hours before
 *
 * Protect with `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends this
 * automatically) or `x-cron-secret`.
 */
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const released = await releaseExpiredHolds();

  const halfWindowMs = (env.CRON_INTERVAL_HOURS * 60 * 60_000) / 2;
  const targetMs = now.getTime() + 24 * 60 * 60_000;
  const windowStart = new Date(targetMs - halfWindowMs);
  const windowEnd = new Date(targetMs + halfWindowMs);

  const due = await db
    .select({ id: bookings.id, startTimeUtc: bookings.startTimeUtc })
    .from(bookings)
    .where(
      and(
        eq(bookings.status, "CONFIRMED"),
        gte(bookings.startTimeUtc, windowStart),
        lte(bookings.startTimeUtc, windowEnd),
        isNull(bookings.reminderSentAt),
      ),
    )
    .orderBy(bookings.startTimeUtc)
    .limit(100);

  let remindersSent = 0;
  const failures: string[] = [];

  for (const booking of due) {
    try {
      await sendConfirmationForBooking(booking.id, "reminder");
      await db
        .update(bookings)
        .set({ reminderSentAt: new Date(), updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
      remindersSent += 1;
    } catch (error) {
      console.error(`[cron] reminder failed for ${booking.id}`, error);
      failures.push(booking.id);
    }
  }

  return NextResponse.json({
    ok: true,
    releasedHolds: released,
    dueReminders: due.length,
    remindersSent,
    failures,
    intervalHours: env.CRON_INTERVAL_HOURS,
    window: { start: windowStart.toISOString(), end: windowEnd.toISOString() },
  });
}

function isAuthorized(request: Request) {
  const secret = env.CRON_SECRET;
  if (!secret) return false;

  const header = request.headers.get("authorization");
  const value = header?.startsWith("Bearer ")
    ? header.slice("Bearer ".length)
    : request.headers.get("x-cron-secret");

  if (!value) return false;
  const provided = Buffer.from(value);
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
