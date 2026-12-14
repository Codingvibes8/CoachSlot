import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";

import { CheckoutStatus } from "@/components/site/checkout-status";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { bookings, services } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string; session_id?: string }>;
}) {
  const params = await searchParams;
  const bookingId = params.bookingId ?? "";

  if (!/^[0-9a-f-]{36}$/i.test(bookingId)) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-5">
        <div className="max-w-md rounded-2xl border border-border bg-card/60 p-8 text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Nothing to see here.</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This checkout link is missing its booking reference.
          </p>
          <Button asChild className="mt-5">
            <Link href="/">Back to booking</Link>
          </Button>
        </div>
      </main>
    );
  }

  const [row] = await db
    .select({ booking: bookings, service: services })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(eq(bookings.id, bookingId))
    .limit(1);

  if (!row) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-5">
        <div className="max-w-md rounded-2xl border border-border bg-card/60 p-8 text-center">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Booking not found.</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Check your confirmation email for the manage link, or start a new booking.
          </p>
          <Button asChild className="mt-5">
            <Link href="/">Back to booking</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <CheckoutStatus
      bookingId={row.booking.id}
      initialStatus={row.booking.status}
      manageToken={row.booking.manageToken}
      startTimeUtc={row.booking.startTimeUtc.toISOString()}
      amountCents={row.booking.amountCents}
      currency={row.booking.currency}
      serviceTitle={row.service.title}
      clientEmail={row.booking.clientEmail}
    />
  );
}
