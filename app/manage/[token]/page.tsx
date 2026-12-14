import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ManageBooking } from "@/components/site/manage-booking";
import { getBookingByToken, refundPreview } from "@/lib/bookings";
import { getTrainerSettings } from "@/lib/settings";
import { todayInZone } from "@/lib/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Manage booking",
  robots: { index: false, follow: false },
};

export default async function ManageBookingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) notFound();

  const row = await getBookingByToken(token);
  if (!row) notFound();

  const settings = await getTrainerSettings();
  const { booking, service } = row;
  const preview = refundPreview(booking, settings);

  return (
    <ManageBooking
      booking={{
        id: booking.id,
        manageToken: booking.manageToken,
        clientName: booking.clientName,
        clientEmail: booking.clientEmail,
        clientPhone: booking.clientPhone,
        status: booking.status,
        startTimeUtc: booking.startTimeUtc.toISOString(),
        endTimeUtc: booking.endTimeUtc.toISOString(),
        amountCents: booking.amountCents,
        currency: booking.currency,
        cancellationReason: booking.cancellationReason,
        hasPayment: Boolean(booking.stripePaymentIntentId),
        refundIssued: Boolean(booking.refundId),
      }}
      service={{
        id: service.id,
        title: service.title,
        durationMins: service.durationMins,
        locationType: service.locationType,
        locationDetails: service.locationDetails ?? "",
      }}
      trainer={{ name: settings.name, timezone: settings.timezone }}
      policy={{
        cancellationWindowHours: settings.cancellationWindowHours,
        refundEligibleAtLoad: preview.eligible,
        refundDeadlineIso: preview.deadline.toISOString(),
      }}
      today={todayInZone(settings.timezone)}
    />
  );
}
