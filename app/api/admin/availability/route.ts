import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth-guard";
import { getDayAvailability, ServiceNotFoundError } from "@/lib/availability";
import { googleBusyIntervals } from "@/lib/google-busy";
import { getTrainerSettings } from "@/lib/settings";
import { addDaysToIsoDate, startOfLocalDayUtc } from "@/lib/time";
import { availabilityQuerySchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Admin variant: ignores minimum notice so walk-ins can be booked today. */
export async function GET(request: Request) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const parsed = availabilityQuerySchema
    .pick({ serviceId: true, date: true })
    .safeParse({
      serviceId: url.searchParams.get("serviceId") ?? undefined,
      date: url.searchParams.get("date") ?? undefined,
    });

  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first ? `${first.path.join(".")}: ${first.message}` : "Invalid query" },
      { status: 400 },
    );
  }

  try {
    const settings = await getTrainerSettings();
    const dayStart = startOfLocalDayUtc(parsed.data.date, settings.timezone);
    const dayEnd = startOfLocalDayUtc(addDaysToIsoDate(parsed.data.date, 1), settings.timezone);
    const busy = await googleBusyIntervals(settings, dayStart, dayEnd);

    const availability = await getDayAvailability({
      serviceId: parsed.data.serviceId,
      date: parsed.data.date,
      busy,
      ignoreMinNotice: true,
    });

    return NextResponse.json(availability, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ServiceNotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("[api/admin/availability]", error);
    return NextResponse.json({ error: "Could not load availability." }, { status: 500 });
  }
}
