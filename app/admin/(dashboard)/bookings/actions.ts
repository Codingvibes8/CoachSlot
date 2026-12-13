"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { bookings } from "@/lib/db/schema";
import { BookingError, cancelBooking, createManualBooking } from "@/lib/bookings";
import { sendConfirmationForBooking } from "@/lib/booking-notifications";
import { queueBackground } from "@/lib/background";
import type { ActionState } from "@/lib/action-state";
import {
  firstErrorMessage,
  flattenFieldErrors,
  manualBookingSchema,
} from "@/lib/validation";

function revalidateBookings() {
  revalidatePath("/admin/bookings");
  revalidatePath("/admin");
  revalidatePath("/");
}

export async function createManualBookingAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = manualBookingSchema.safeParse({
    serviceId: formData.get("serviceId"),
    date: formData.get("date"),
    time: formData.get("time"),
    clientName: formData.get("clientName"),
    clientEmail: formData.get("clientEmail"),
    clientPhone: formData.get("clientPhone") ?? "",
    intakeNotes: formData.get("intakeNotes") ?? "",
    status: formData.get("status") ?? "CONFIRMED",
    sendEmail: formData.get("sendEmail") ?? "false",
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: firstErrorMessage(parsed.error),
      fieldErrors: flattenFieldErrors(parsed.error),
    };
  }

  try {
    const { booking } = await createManualBooking(parsed.data);
    if (parsed.data.sendEmail) {
      queueBackground(() => sendConfirmationForBooking(booking.id, "confirmation"), "manual-booking-email");
    }
    revalidateBookings();
    return {
      status: "success",
      message: parsed.data.sendEmail
        ? "Booking created and confirmation queued."
        : "Booking created.",
    };
  } catch (error) {
    if (error instanceof BookingError) return { status: "error", message: error.message };
    console.error("createManualBookingAction failed", error);
    return { status: "error", message: "Could not create the booking." };
  }
}

export async function cancelBookingAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) return { status: "error", message: "Unknown booking." };

  const refund = formData.get("refund") === "true";

  try {
    const result = await cancelBooking({
      bookingId,
      reason: "admin",
      refund,
    });

    revalidateBookings();

    if (result.alreadyCancelled) {
      return { status: "success", message: "That booking was already cancelled." };
    }

    return {
      status: "success",
      message: result.refundIssued
        ? "Booking cancelled and refund issued."
        : result.refundError
          ? result.refundError
          : "Booking cancelled.",
    };
  } catch (error) {
    if (error instanceof BookingError) return { status: "error", message: error.message };
    console.error("cancelBookingAction failed", error);
    return { status: "error", message: "Could not cancel the booking." };
  }
}

export async function markBookingCompleted(formData: FormData): Promise<void> {
  await requireAdmin();
  const bookingId = String(formData.get("bookingId") ?? "");
  if (!bookingId) return;

  await db
    .update(bookings)
    .set({ status: "COMPLETED", updatedAt: new Date() })
    .where(eq(bookings.id, bookingId));

  revalidateBookings();
}
