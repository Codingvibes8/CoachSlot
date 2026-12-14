import { and, eq, gt, inArray, isNotNull, lt, lte, ne } from "drizzle-orm";

import { db, type Database } from "@/lib/db";
import {
  bookings,
  services,
  type Booking,
  type Service,
  type TrainerSettings,
} from "@/lib/db/schema";
import {
  assertSlotAvailable,
  getServiceById,
  SlotUnavailableError,
  type AvailableSlot,
  type BusyInterval,
  type DbClient,
} from "@/lib/availability";
import { sendConfirmationForBooking, sendCancellationForBooking } from "@/lib/booking-notifications";
import { queueBackground } from "@/lib/background";
import { env } from "@/lib/env";
import { fetchGoogleBusyIntervals } from "@/lib/google-calendar";
import { getTrainerSettings, lockTrainerRow } from "@/lib/settings";
import { getStripe, stripeEnabled } from "@/lib/stripe";
import { generateManageToken, holdExpiryFrom } from "@/lib/tokens";
import { zonedDateTimeToUtc } from "@/lib/time";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export class BookingError extends Error {
  status: number;
  code: string;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "BookingError";
    this.code = code;
    this.status = status;
  }
}

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

export async function releaseExpiredHolds(client: DbClient = db): Promise<number> {
  const now = new Date();
  const result = await client
    .update(bookings)
    .set({
      status: "CANCELLED",
      cancellationReason: "hold-expired",
      cancelledAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(bookings.status, "PENDING"),
        isNotNull(bookings.holdExpiresAt),
        lte(bookings.holdExpiresAt, now),
      ),
    );

  return result.rowCount ?? 0;
}

export function isExclusionViolation(error: unknown): boolean {
  const candidate = error as { code?: string; constraint?: string; message?: string } | null;
  return (
    candidate?.code === "23P01" ||
    candidate?.constraint === "bookings_no_overlap" ||
    Boolean(candidate?.message?.includes("bookings_no_overlap"))
  );
}

async function googleBusyFor(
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
    // Fail open: a Google outage must not take the booking page down.
    console.error("[availability] Google freeBusy failed; continuing without it", error);
    return [];
  }
}

/**
 * Locks the trainer row, releases stale holds, then verifies the slot again.
 * Everything after this point runs serialised for the single trainer, and the
 * GiST exclusion constraint is the final backstop.
 */
async function prepareSlot(
  tx: Tx,
  params: {
    serviceId: string;
    startTimeUtc: Date;
    settings: TrainerSettings;
    service: Service;
    busy?: BusyInterval[];
    excludeBookingId?: string;
    ignoreMinNotice?: boolean;
  },
): Promise<AvailableSlot> {
  await lockTrainerRow(tx);
  await releaseExpiredHolds(tx);

  try {
    return await assertSlotAvailable(
      {
        serviceId: params.serviceId,
        startTimeUtc: params.startTimeUtc,
        ignoreMinNotice: params.ignoreMinNotice,
        excludeBookingId: params.excludeBookingId,
      },
      tx,
      { settings: params.settings, service: params.service },
    );
  } catch (error) {
    if (error instanceof SlotUnavailableError) {
      throw new BookingError("SLOT_UNAVAILABLE", error.message, 409);
    }
    throw error;
  }
}

async function insertBooking(tx: Tx, values: typeof bookings.$inferInsert) {
  try {
    const [row] = await tx.insert(bookings).values(values).returning();
    return row;
  } catch (error) {
    if (isExclusionViolation(error)) {
      throw new BookingError("SLOT_UNAVAILABLE", "That time was just taken. Pick another slot.", 409);
    }
    throw error;
  }
}

/* -------------------------------------------------------------------------- */
/*                              Guest creation                                */
/* -------------------------------------------------------------------------- */

export type CreateGuestBookingResult = {
  booking: Booking;
  service: Service;
  checkoutUrl: string | null;
  requestId: string;
};

export async function createGuestBooking(input: {
  serviceId: string;
  startTimeUtc: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  intakeNotes?: string;
  clientTimezone?: string;
  now?: Date;
}): Promise<CreateGuestBookingResult> {
  const now = input.now ?? new Date();
  const settings = await getTrainerSettings();
  const service = await getServiceById(input.serviceId, db, { activeOnly: true });

  if (!service) {
    throw new BookingError("SERVICE_NOT_FOUND", "That service is not available.", 404);
  }

  const start = new Date(input.startTimeUtc);
  if (Number.isNaN(start.getTime())) {
    throw new BookingError("INVALID_TIME", "That start time is not valid.", 400);
  }

  const isPaid = service.priceCents > 0;
  if (isPaid && !stripeEnabled) {
    throw new BookingError("PAYMENTS_DISABLED", "Payments are not configured yet.", 503);
  }

  const dayEnd = new Date(start.getTime() + 2 * 24 * 60 * 60_000);
  const busy = await googleBusyFor(settings, new Date(start.getTime() - 24 * 60 * 60_000), dayEnd);

  // Fast pre-check for a friendly error before opening a transaction.
  try {
    await assertSlotAvailable(
      { serviceId: service.id, startTimeUtc: start, now },
      db,
      { settings, service },
    );
  } catch (error) {
    if (error instanceof SlotUnavailableError) {
      throw new BookingError("SLOT_UNAVAILABLE", error.message, 409);
    }
    throw error;
  }

  const manageToken = generateManageToken();
  const holdExpiresAt = isPaid ? holdExpiryFrom(now) : null;

  const booking = await db.transaction(async (tx) => {
    const slot = await prepareSlot(tx, {
      serviceId: service.id,
      startTimeUtc: start,
      settings,
      service,
      busy,
    });

    const end = new Date(slot.endTimeUtc);
    return insertBooking(tx, {
      serviceId: service.id,
      clientName: input.clientName,
      clientEmail: input.clientEmail,
      clientPhone: input.clientPhone ?? null,
      intakeNotes: input.intakeNotes ?? null,
      clientTimezone: input.clientTimezone ?? null,
      startTimeUtc: start,
      endTimeUtc: end,
      bufferMins: service.bufferMins,
      blockedEndUtc: new Date(end.getTime() + service.bufferMins * 60_000),
      status: isPaid ? "PENDING" : "CONFIRMED",
      amountCents: service.priceCents,
      currency: service.currency,
      manageToken,
      holdExpiresAt,
    });
  });

  if (!isPaid) {
    queueBackground(() => sendConfirmationForBooking(booking.id, "confirmation"), "confirmation-email");
    return { booking, service, checkoutUrl: null, requestId: booking.id };
  }

  try {
    const stripe = getStripe();
    const appUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: booking.clientEmail,
      client_reference_id: booking.id,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: service.currency,
            unit_amount: service.priceCents,
            product_data: {
              name: service.title,
              description: `${service.durationMins} minutes with ${settings.name}`,
            },
          },
        },
      ],
      metadata: {
        bookingId: booking.id,
        manageToken: booking.manageToken,
        serviceId: service.id,
      },
      payment_intent_data: {
        metadata: { bookingId: booking.id },
        description: `${service.title} — ${booking.clientName}`,
      },
      success_url: `${appUrl}/checkout/success?bookingId=${booking.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/checkout/cancelled?bookingId=${booking.id}`,
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    });

    if (!session.url) throw new Error("Stripe did not return a checkout URL");

    const [updated] = await db
      .update(bookings)
      .set({ stripeSessionId: session.id, updatedAt: new Date() })
      .where(eq(bookings.id, booking.id))
      .returning();

    return { booking: updated ?? booking, service, checkoutUrl: session.url, requestId: booking.id };
  } catch (error) {
    console.error("[stripe] checkout creation failed", error);
    // Release the hold immediately — never strand a slot because Stripe failed.
    await db
      .update(bookings)
      .set({
        status: "CANCELLED",
        cancellationReason: "payment-failed",
        cancelledAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(bookings.id, booking.id), eq(bookings.status, "PENDING")));

    throw new BookingError(
      "PAYMENT_FAILED",
      "We could not start checkout. Please try again in a moment.",
      502,
    );
  }
}

/* -------------------------------------------------------------------------- */
/*                            Manual (admin) booking                          */
/* -------------------------------------------------------------------------- */

export async function createManualBooking(input: {
  serviceId: string;
  date: string;
  time: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  intakeNotes?: string;
  status: "CONFIRMED" | "COMPLETED";
  now?: Date;
}): Promise<{ booking: Booking; service: Service }> {
  const now = input.now ?? new Date();
  const settings = await getTrainerSettings();
  const service = await getServiceById(input.serviceId);

  if (!service) throw new BookingError("SERVICE_NOT_FOUND", "That service does not exist.", 404);

  const start = zonedDateTimeToUtc(input.date, input.time, settings.timezone);
  if (Number.isNaN(start.getTime())) {
    throw new BookingError("INVALID_TIME", "That date and time are not valid.", 400);
  }

  const busy = await googleBusyFor(
    settings,
    new Date(start.getTime() - 24 * 60 * 60_000),
    new Date(start.getTime() + 2 * 24 * 60 * 60_000),
  );

  const booking = await db.transaction(async (tx) => {
    const slot = await prepareSlot(tx, {
      serviceId: service.id,
      startTimeUtc: start,
      settings,
      service,
      busy,
      ignoreMinNotice: true,
    });

    const end = new Date(slot.endTimeUtc);
    return insertBooking(tx, {
      serviceId: service.id,
      clientName: input.clientName,
      clientEmail: input.clientEmail,
      clientPhone: input.clientPhone ?? null,
      intakeNotes: input.intakeNotes ?? null,
      clientTimezone: settings.timezone,
      startTimeUtc: start,
      endTimeUtc: end,
      bufferMins: service.bufferMins,
      blockedEndUtc: new Date(end.getTime() + service.bufferMins * 60_000),
      status: input.status,
      amountCents: service.priceCents,
      currency: service.currency,
      manageToken: generateManageToken(),
      holdExpiresAt: null,
    });
  });

  return { booking, service };
}

/* -------------------------------------------------------------------------- */
/*                              Payment fulfilment                            */
/* -------------------------------------------------------------------------- */

export type ConfirmOutcome = "confirmed" | "already-confirmed" | "needs-refund";

export async function confirmPaidBooking(params: {
  bookingId: string;
  sessionId?: string | null;
  paymentIntentId?: string | null;
}): Promise<{ booking: Booking; outcome: ConfirmOutcome }> {
  const result = await db.transaction(async (tx) => {
    await lockTrainerRow(tx);

    const [booking] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, params.bookingId))
      .for("update")
      .limit(1);

    if (!booking) throw new BookingError("NOT_FOUND", "Booking not found.", 404);

    if (booking.status === "CONFIRMED" || booking.status === "COMPLETED") {
      return { booking, outcome: "already-confirmed" as ConfirmOutcome };
    }

    let outcome: ConfirmOutcome = "confirmed";

    if (booking.status === "CANCELLED") {
      const canReclaim =
        booking.cancellationReason === "hold-expired" &&
        new Date(booking.startTimeUtc).getTime() > Date.now();

      if (canReclaim) {
        const [conflict] = await tx
          .select({ id: bookings.id })
          .from(bookings)
          .where(
            and(
              inArray(bookings.status, ["PENDING", "CONFIRMED"]),
              ne(bookings.id, booking.id),
              lt(bookings.startTimeUtc, booking.blockedEndUtc),
              gt(bookings.blockedEndUtc, booking.startTimeUtc),
            ),
          )
          .limit(1);

        if (!conflict) outcome = "confirmed";
        else outcome = "needs-refund";
      } else {
        outcome = "needs-refund";
      }
    }

    const [updated] = await tx
      .update(bookings)
      .set({
        status: outcome === "confirmed" ? "CONFIRMED" : "CANCELLED",
        stripeSessionId: params.sessionId ?? booking.stripeSessionId,
        stripePaymentIntentId: params.paymentIntentId ?? booking.stripePaymentIntentId,
        holdExpiresAt: null,
        cancelledAt: outcome === "confirmed" ? null : booking.cancelledAt,
        cancellationReason: outcome === "confirmed" ? null : "hold-expired",
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, booking.id))
      .returning();

    return { booking: updated ?? booking, outcome };
  });

  if (result.outcome === "confirmed") {
    queueBackground(() => sendConfirmationForBooking(result.booking.id, "confirmation"), "confirmation-email");
  }

  return result;
}

export async function releasePendingBookingBySession(sessionId: string): Promise<Booking | null> {
  const [row] = await db
    .select()
    .from(bookings)
    .where(eq(bookings.stripeSessionId, sessionId))
    .limit(1);

  if (!row || row.status !== "PENDING") return row ?? null;

  const [updated] = await db
    .update(bookings)
    .set({
      status: "CANCELLED",
      cancellationReason: "payment-failed",
      cancelledAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(bookings.id, row.id), eq(bookings.status, "PENDING")))
    .returning();

  return updated ?? row;
}

/* -------------------------------------------------------------------------- */
/*                                  Lookups                                   */
/* -------------------------------------------------------------------------- */

export async function getBookingByToken(token: string) {
  const [row] = await db
    .select({ booking: bookings, service: services })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(eq(bookings.manageToken, token))
    .limit(1);

  return row ?? null;
}

export async function getBookingById(id: string) {
  const [row] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
  return row ?? null;
}

/* -------------------------------------------------------------------------- */
/*                             Reschedule / cancel                            */
/* -------------------------------------------------------------------------- */

export type RescheduleResult = {
  booking: Booking;
  service: Service;
  previousStartUtc: Date;
};

export async function rescheduleBooking(params: {
  manageToken: string;
  startTimeUtc: string;
  now?: Date;
}): Promise<RescheduleResult> {
  const now = params.now ?? new Date();
  const settings = await getTrainerSettings();
  const target = new Date(params.startTimeUtc);

  if (Number.isNaN(target.getTime())) {
    throw new BookingError("INVALID_TIME", "That start time is not valid.", 400);
  }

  const existing = await getBookingByToken(params.manageToken);
  if (!existing) throw new BookingError("NOT_FOUND", "Booking not found.", 404);

  const { booking, service } = existing;
  if (booking.status === "CANCELLED") {
    throw new BookingError("CANCELLED", "This booking has already been cancelled.", 409);
  }
  if (booking.startTimeUtc.getTime() <= now.getTime()) {
    throw new BookingError("TOO_LATE", "This session has already started.", 409);
  }

  const busy = await googleBusyFor(
    settings,
    new Date(target.getTime() - 24 * 60 * 60_000),
    new Date(target.getTime() + 2 * 24 * 60 * 60_000),
  );

  const previousStartUtc = booking.startTimeUtc;

  const updated = await db.transaction(async (tx) => {
    const slot = await prepareSlot(tx, {
      serviceId: booking.serviceId,
      startTimeUtc: target,
      settings,
      service,
      busy,
      excludeBookingId: booking.id,
    });

    const end = new Date(slot.endTimeUtc);
    const [row] = await tx
      .update(bookings)
      .set({
        startTimeUtc: target,
        endTimeUtc: end,
        blockedEndUtc: new Date(end.getTime() + service.bufferMins * 60_000),
        bufferMins: service.bufferMins,
        updatedAt: new Date(),
      })
      .where(and(eq(bookings.id, booking.id), eq(bookings.status, "CONFIRMED")))
      .returning();

    if (!row) {
      throw new BookingError("NOT_RESCHEDULABLE", "This booking can no longer be moved.", 409);
    }
    return row;
  });

  queueBackground(() => sendConfirmationForBooking(updated.id, "rescheduled"), "reschedule-email");

  return { booking: updated, service, previousStartUtc };}

export type CancelResult = {
  booking: Booking;
  alreadyCancelled: boolean;
  refundEligible: boolean;
  refundIssued: boolean;
  refundAmountCents: number;
  refundError?: string;
  policyHours: number;
};

export async function cancelBooking(params: {
  manageToken?: string;
  bookingId?: string;
  reason?: "client" | "admin";
  refund?: boolean;
  now?: Date;
}): Promise<CancelResult> {
  const now = params.now ?? new Date();
  const settings = await getTrainerSettings();

  const existing = params.manageToken
    ? await getBookingByToken(params.manageToken)
    : params.bookingId
      ? await db
          .select({ booking: bookings, service: services })
          .from(bookings)
          .innerJoin(services, eq(bookings.serviceId, services.id))
          .where(eq(bookings.id, params.bookingId))
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : null;

  if (!existing) throw new BookingError("NOT_FOUND", "Booking not found.", 404);

  const { booking } = existing;

  if (booking.status === "CANCELLED") {
    return {
      booking,
      alreadyCancelled: true,
      refundEligible: false,
      refundIssued: false,
      refundAmountCents: 0,
      policyHours: settings.cancellationWindowHours,
    };
  }

  if (booking.status === "COMPLETED") {
    throw new BookingError("COMPLETED", "Completed sessions cannot be cancelled.", 409);
  }

  if (booking.startTimeUtc.getTime() <= now.getTime()) {
    throw new BookingError("TOO_LATE", "This session has already started.", 409);
  }

  const deadline = new Date(
    booking.startTimeUtc.getTime() - settings.cancellationWindowHours * 60 * 60_000,
  );
  const refundEligible =
    booking.amountCents > 0 &&
    Boolean(booking.stripePaymentIntentId) &&
    (params.reason === "admin"
      ? params.refund !== false
      : now.getTime() <= deadline.getTime());

  const [updated] = await db
    .update(bookings)
    .set({
      status: "CANCELLED",
      cancelledAt: now,
      cancellationReason: params.reason ?? "client",
      updatedAt: now,
    })
    .where(and(eq(bookings.id, booking.id), inArray(bookings.status, ["PENDING", "CONFIRMED"])))
    .returning();

  if (!updated) {
    throw new BookingError("CANCELLED", "This booking was just cancelled.", 409);
  }

  let refundIssued = false;
  let refundError: string | undefined;

  if (refundEligible) {
    try {
      const stripe = getStripe();
      const refund = await stripe.refunds.create({
        payment_intent: booking.stripePaymentIntentId!,
        reason: "requested_by_customer",
        metadata: { bookingId: booking.id },
      });
      await db
        .update(bookings)
        .set({ refundId: refund.id, updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
      refundIssued = true;
    } catch (error) {
      console.error("[stripe] refund failed", error);
      refundError =
        "The cancellation went through, but the refund needs a manual retry. We've logged it.";
    }
  }

  queueBackground(() => sendCancellationForBooking(updated.id, refundIssued), "cancellation-email");
  return {
    booking: updated,
    alreadyCancelled: false,
    refundEligible,
    refundIssued,
    refundAmountCents: refundIssued ? updated.amountCents : 0,
    refundError,
    policyHours: settings.cancellationWindowHours,
  };
}

/** Read-only refund preview for the manage page. */
export function refundPreview(
  booking: Booking,
  settings: TrainerSettings,
  now = new Date(),
): { eligible: boolean; deadline: Date; amountCents: number } {
  const deadline = new Date(
    booking.startTimeUtc.getTime() - settings.cancellationWindowHours * 60 * 60_000,
  );
  return {
    eligible:
      booking.amountCents > 0 &&
      Boolean(booking.stripePaymentIntentId) &&
      now.getTime() <= deadline.getTime(),
    deadline,
    amountCents: booking.amountCents,
  };
}

/** Used by the webhook when a payment lands after the hold expired and the slot was lost. */
export async function refundLatePayment(booking: Booking): Promise<boolean> {
  if (!booking.stripePaymentIntentId) return false;
  try {
    const stripe = getStripe();
    const refund = await stripe.refunds.create({
      payment_intent: booking.stripePaymentIntentId,
      reason: "requested_by_customer",
      metadata: { bookingId: booking.id, note: "Slot no longer available" },
    });
    await db
      .update(bookings)
      .set({ refundId: refund.id, cancellationReason: "hold-expired", updatedAt: new Date() })
      .where(eq(bookings.id, booking.id));
    return true;
  } catch (error) {
    console.error("[stripe] late-payment refund failed", error);
    return false;
  }
}
