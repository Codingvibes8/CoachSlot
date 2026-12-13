import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { bookings, services, type Booking, type Service, type TrainerSettings } from "@/lib/db/schema";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  updateCalendarEvent,
} from "@/lib/google-calendar";
import {
  sendBookingConfirmedEmail,
  sendCancellationEmail,
  sendPaymentFailedEmail,
} from "@/lib/email";
import { getTrainerSettings } from "@/lib/settings";
import { env } from "@/lib/env";

export type BookingContext = { booking: Booking; service: Service; settings: TrainerSettings };

export async function loadBookingContext(bookingId: string): Promise<BookingContext | null> {
  const [row] = await db
    .select({ booking: bookings, service: services })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(eq(bookings.id, bookingId))
    .limit(1);

  if (!row) return null;
  const settings = await getTrainerSettings();
  return { ...row, settings };
}

function calendarEventInput(context: BookingContext) {
  const { booking, service, settings } = context;
  const manageUrl = `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/manage/${booking.manageToken}`;

  return {
    summary: `${service.title} — ${booking.clientName}`,
    description: [
      `Client: ${booking.clientName}`,
      `Email: ${booking.clientEmail}`,
      booking.clientPhone ? `Phone: ${booking.clientPhone}` : "",
      booking.intakeNotes ? `\nNotes:\n${booking.intakeNotes}` : "",
      `\nManage: ${manageUrl}`,
    ]
      .filter(Boolean)
      .join("\n"),
    location: service.locationDetails,
    startUtc: booking.startTimeUtc,
    endUtc: booking.endTimeUtc,
    timezone: settings.timezone,
    attendeeEmail: booking.clientEmail,
    attendeeName: booking.clientName,
  };
}

/** Creates or updates the trainer's Google Calendar event for this booking. */
export async function syncCalendarForBooking(context: BookingContext): Promise<void> {
  const { booking, settings } = context;
  if (!settings.googleRefreshToken) return;

  const calendarId = settings.googleCalendarId || "primary";
  try {
    if (booking.googleEventId) {
      await updateCalendarEvent(
        settings.googleRefreshToken,
        calendarId,
        booking.googleEventId,
        calendarEventInput(context),
      );
      return;
    }

    const eventId = await createCalendarEvent(
      settings.googleRefreshToken,
      calendarId,
      calendarEventInput(context),
    );

    if (eventId) {
      await db.update(bookings).set({ googleEventId: eventId }).where(eq(bookings.id, booking.id));
    }
  } catch (error) {
    console.error("[google] calendar sync failed", error);
  }
}

export async function removeCalendarForBooking(context: BookingContext): Promise<void> {
  const { booking, settings } = context;
  if (!settings.googleRefreshToken || !booking.googleEventId) return;

  try {
    await deleteCalendarEvent(
      settings.googleRefreshToken,
      settings.googleCalendarId || "primary",
      booking.googleEventId,
    );
    await db.update(bookings).set({ googleEventId: null }).where(eq(bookings.id, booking.id));
  } catch (error) {
    console.error("[google] calendar delete failed", error);
  }
}

export async function sendConfirmationForBooking(
  bookingId: string,
  kind: "confirmation" | "reminder" | "rescheduled" = "confirmation",
): Promise<void> {
  const context = await loadBookingContext(bookingId);
  if (!context) return;

  const result = await sendBookingConfirmedEmail(context, kind);
  if (kind === "confirmation" && result.ok && !result.skipped) {
    await db
      .update(bookings)
      .set({ confirmationSentAt: new Date() })
      .where(eq(bookings.id, bookingId));
  }

  if (kind !== "reminder") {
    await syncCalendarForBooking(context);
  }
}

export async function sendCancellationForBooking(bookingId: string, refunded: boolean): Promise<void> {
  const context = await loadBookingContext(bookingId);
  if (!context) return;
  await sendCancellationEmail(context, refunded);
  await removeCalendarForBooking(context);
}

export async function sendPaymentFailedForBooking(bookingId: string): Promise<void> {
  const context = await loadBookingContext(bookingId);
  if (!context) return;
  await sendPaymentFailedEmail(context);
}
