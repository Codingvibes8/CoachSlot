import { NextResponse } from "next/server";

import {
  getDayAvailability,
  ServiceNotFoundError,
} from "@/lib/availability";
import { googleBusyIntervals } from "@/lib/google-busy";
import { getTrainerSettings } from "@/lib/settings";
import { addDaysToIsoDate, startOfLocalDayUtc } from "@/lib/time";
import { availabilityQuerySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = availabilityQuerySchema.safeParse({
    serviceId: url.searchParams.get("serviceId") ?? undefined,
    date: url.searchParams.get("date") ?? undefined,
    excludeBookingId: url.searchParams.get("excludeBookingId") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query", issues: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const { serviceId, date, excludeBookingId } = parsed.data;

  try {
    const settings = await getTrainerSettings();
    const dayStart = startOfLocalDayUtc(date, settings.timezone);
    const dayEnd = startOfLocalDayUtc(addDaysToIsoDate(date, 1), settings.timezone);

    const busy = await googleBusyIntervals(settings, dayStart, dayEnd);

    const availability = await getDayAvailability({
      serviceId,
      date,
      busy,
      excludeBookingId,
    });

    return NextResponse.json(availability, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof ServiceNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("[api/availability]", error);
    return NextResponse.json({ error: "Could not load availability." }, { status: 500 });
  }
}
