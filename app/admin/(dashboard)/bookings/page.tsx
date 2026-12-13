import { asc } from "drizzle-orm";

import { db } from "@/lib/db";
import { services } from "@/lib/db/schema";
import { listBookings } from "@/lib/admin-queries";
import { getTrainerSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";

import { BookingsManager } from "./bookings-manager";

export const metadata = { title: "Bookings" };

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; new?: string }>;
}) {
  const params = await searchParams;
  const view = params.view === "past" ? "past" : params.view === "all" ? "all" : "upcoming";

  const [rows, activeServices, settings] = await Promise.all([
    listBookings(view),
    db
      .select({
        id: services.id,
        title: services.title,
        durationMins: services.durationMins,
        priceCents: services.priceCents,
        currency: services.currency,
        isActive: services.isActive,
      })
      .from(services)
      .orderBy(asc(services.sortOrder)),
    getTrainerSettings(),
  ]);

  const bookings = rows.map(({ booking, service }) => ({
    id: booking.id,
    clientName: booking.clientName,
    clientEmail: booking.clientEmail,
    clientPhone: booking.clientPhone,
    intakeNotes: booking.intakeNotes,
    startTimeUtc: booking.startTimeUtc.toISOString(),
    endTimeUtc: booking.endTimeUtc.toISOString(),
    status: booking.status,
    amountCents: booking.amountCents,
    currency: booking.currency,
    manageToken: booking.manageToken,
    holdExpiresAt: booking.holdExpiresAt?.toISOString() ?? null,
    cancellationReason: booking.cancellationReason,
    service: {
      id: service.id,
      title: service.title,
      durationMins: service.durationMins,
      bufferMins: service.bufferMins,
      locationType: service.locationType,
      locationDetails: service.locationDetails,
    },
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Schedule"
        title="Bookings"
        description="Every session, walk-in and phone booking in one list. Times are shown in your training timezone."
        actions={null}
      />
      <BookingsManager
        bookings={bookings}
        services={activeServices}
        timezone={settings.timezone}
        view={view}
        openNew={params.new === "1"}
      />
    </div>
  );
}
