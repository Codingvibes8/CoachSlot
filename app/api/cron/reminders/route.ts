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
 * Hourly cron:
 *  - releases stale 10-minute checkout holds
 *  - emails a reminder for confirmed sessions starting in ~24 hours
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

  const windowStart = new Date(now.getTime() + 23 * 60 * 60_000);
  const windowEnd = new Date(now.getTime() + 25 * 60 * 60_000);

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
