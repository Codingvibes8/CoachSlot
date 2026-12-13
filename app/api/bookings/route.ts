import { NextResponse } from "next/server";

import { BookingError, createGuestBooking } from "@/lib/bookings";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createBookingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const limit = rateLimit(`bookings:${clientIp(request)}`, 12, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many booking attempts. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createBookingSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check the form.", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const result = await createGuestBooking(parsed.data);

    return NextResponse.json(
      {
        bookingId: result.booking.id,
        status: result.booking.status,
        checkoutUrl: result.checkoutUrl,
        manageUrl: `/manage/${result.booking.manageToken}`,
        service: {
          title: result.service.title,
          durationMins: result.service.durationMins,
          priceCents: result.service.priceCents,
          currency: result.service.currency,
        },
        startTimeUtc: result.booking.startTimeUtc.toISOString(),
        endTimeUtc: result.booking.endTimeUtc.toISOString(),
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status },
      );
    }
    console.error("[api/bookings] POST failed", error);
    return NextResponse.json(
      { error: "Something went wrong while booking. Please try again." },
      { status: 500 },
    );
  }
}
