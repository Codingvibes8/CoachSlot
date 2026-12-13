import type Stripe from "stripe";
import { NextResponse } from "next/server";

import {
  confirmPaidBooking,
  refundLatePayment,
  releasePendingBookingBySession,
} from "@/lib/bookings";
import { sendPaymentFailedForBooking } from "@/lib/booking-notifications";
import { queueBackground } from "@/lib/background";
import { env, stripeEnabled } from "@/lib/env";
import { getStripe } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stripe webhook handler.
 * Signature verification is mandatory in every environment.
 */
export async function POST(request: Request) {
  if (!stripeEnabled || !env.STRIPE_WEBHOOK_SECRET) {
    console.error("[stripe webhook] not configured");
    return NextResponse.json({ error: "Stripe webhook is not configured." }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature header." }, { status: 400 });
  }

  const payload = await request.text();
  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(payload, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (error) {
    console.error("[stripe webhook] signature verification failed", error);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (event.type === "checkout.session.completed" && session.payment_status === "unpaid") {
          // Async methods: wait for async_payment_succeeded.
          break;
        }

        const bookingId = session.metadata?.bookingId ?? session.client_reference_id;
        if (!bookingId) {
          console.warn("[stripe webhook] session without bookingId", session.id);
          break;
        }

        const paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        const result = await confirmPaidBooking({
          bookingId,
          sessionId: session.id,
          paymentIntentId,
        });

        if (result.outcome === "needs-refund") {
          const refunded = await refundLatePayment(result.booking);
          console.warn(
            `[stripe webhook] paid after hold expired for ${bookingId}; refund ${refunded ? "issued" : "FAILED"}`,
          );
        }
        break;
      }

      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const booking = await releasePendingBookingBySession(session.id);
        if (booking && booking.status === "CANCELLED" && booking.cancellationReason === "payment-failed") {
          queueBackground(() => sendPaymentFailedForBooking(booking.id), "payment-failed-email");
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[stripe webhook] handler failed", error);
    return NextResponse.json({ error: "Webhook handler failed." }, { status: 500 });
  }
}
