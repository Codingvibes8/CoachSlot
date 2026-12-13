import { NextResponse } from "next/server";

import { getBookingById } from "@/lib/bookings";

export const dynamic = "force-dynamic";

/** Minimal public status endpoint used by the checkout success page. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const bookingId = url.searchParams.get("bookingId");

  if (!bookingId || !/^[0-9a-f-]{36}$/i.test(bookingId)) {
    return NextResponse.json({ error: "bookingId is required" }, { status: 400 });
  }

  const booking = await getBookingById(bookingId);
  if (!booking) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(
    {
      status: booking.status,
      startTimeUtc: booking.startTimeUtc.toISOString(),
      amountCents: booking.amountCents,
      manageToken: booking.manageToken,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
