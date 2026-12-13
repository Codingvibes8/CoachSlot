import { asc } from "drizzle-orm";

import { db } from "@/lib/db";
import { services } from "@/lib/db/schema";
import { getTrainerSettings } from "@/lib/settings";

import { PageHeader } from "@/components/admin/page-header";
import { ServiceManager } from "./service-manager";

export const metadata = { title: "Services" };

export default async function ServicesPage() {
  const [rows, settings] = await Promise.all([
    db.select().from(services).orderBy(asc(services.sortOrder), asc(services.createdAt)),
    getTrainerSettings(),
  ]);

  const items = rows.map((service) => ({
    id: service.id,
    title: service.title,
    description: service.description,
    durationMins: service.durationMins,
    priceCents: service.priceCents,
    currency: service.currency,
    bufferMins: service.bufferMins,
    locationType: service.locationType,
    locationDetails: service.locationDetails ?? "",
    isActive: service.isActive,
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Offer"
        title="Services"
        description="What clients can book, how long it runs, and what it costs. Inactive services disappear from the storefront instantly."
      />
      <ServiceManager services={items} timezone={settings.timezone} />
    </div>
  );
}
