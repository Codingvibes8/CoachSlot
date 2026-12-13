import { fetchGoogleBusyIntervals } from "@/lib/google-calendar";
import type { TrainerSettings } from "@/lib/db/schema";
import type { BusyInterval } from "@/lib/availability";

/**
 * Google busy blocks for the requested range. Failures are logged and treated
 * as "no busy time" so a Google outage cannot take bookings down.
 */
export async function googleBusyIntervals(
  settings: TrainerSettings,
  start: Date,
  end: Date,
): Promise<BusyInterval[]> {
  if (!settings.googleRefreshToken) return [];

  try {
    return await fetchGoogleBusyIntervals({
      refreshToken: settings.googleRefreshToken,
      calendarId: settings.googleCalendarId,
      timeMin: start,
      timeMax: end,
    });
  } catch (error) {
    console.error("[availability] Google freeBusy failed; continuing without it", error);
    return [];
  }
}
