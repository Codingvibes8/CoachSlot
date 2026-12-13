import { NextResponse } from "next/server";

import { BookingError, cancelBooking, rescheduleBooking } from "@/lib/bookings";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { manageActionSchema } from "@/lib/validation";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const tokenSchema = z.string().min(16).max(128).regex(/^[A-Za-z0-9_-]+$/);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ manage_token: string }> },
) {
  const { manage_token } = await params;

  const token = tokenSchema.safeParse(manage_token);
  if (!token.success) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const limit = rateLimit(`manage:${token.data}:${clientIp(request)}`, 30, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many changes. Please wait a moment." }, { status: 429 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = manageActionSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  try {
    if (parsed.data.action === "cancel") {
      const result = await cancelBooking({ manageToken: token.data, reason: "client" });

      return NextResponse.json({
        action: "cancel" as const,
        status: result.booking.status,
        alreadyCancelled: result.alreadyCancelled,
        refunded: result.refundIssued,
        refundEligible: result.refundEligible,
        refundAmountCents: result.refundAmountCents,
        refundError: result.refundError,
        policyHours: result.policyHours,
        startTimeUtc: result.booking.startTimeUtc.toISOString(),
      });
    }

    const result = await rescheduleBooking({
      manageToken: token.data,
      startTimeUtc: parsed.data.startTimeUtc,
    });

    return NextResponse.json({
      action: "reschedule" as const,
      status: result.booking.status,
      startTimeUtc: result.booking.startTimeUtc.toISOString(),
      endTimeUtc: result.booking.endTimeUtc.toISOString(),
      previousStartUtc: result.previousStartUtc.toISOString(),
    });
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error("[api/bookings/[token]] PATCH failed", error);
    return NextResponse.json({ error: "Could not update this booking." }, { status: 500 });
  }
}
