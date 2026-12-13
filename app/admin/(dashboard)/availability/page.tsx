import { asc } from "drizzle-orm";

import { db } from "@/lib/db";
import { availabilityOverrides, availabilityRules } from "@/lib/db/schema";
import { getTrainerSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";

import { AvailabilityEditor } from "./availability-editor";

export const metadata = { title: "Availability" };

export default async function AvailabilityPage() {
  const [rules, overrides, settings] = await Promise.all([
    db.select().from(availabilityRules).orderBy(asc(availabilityRules.dayOfWeek), asc(availabilityRules.startTime)),
    db.select().from(availabilityOverrides).orderBy(asc(availabilityOverrides.date)),
    getTrainerSettings(),
  ]);

  return (
    <div>
      <PageHeader
        eyebrow="Hours"
        title="Availability"
        description={`Weekly windows repeat on your local clock (${settings.timezone}). Date overrides replace a single day — daylight-saving transitions are handled automatically.`}
      />
      <AvailabilityEditor
        timezone={settings.timezone}
        rules={rules.map((rule) => ({
          id: rule.id,
          dayOfWeek: rule.dayOfWeek,
          startTime: rule.startTime.slice(0, 5),
          endTime: rule.endTime.slice(0, 5),
        }))}
        overrides={overrides.map((override) => ({
          id: override.id,
          date: override.date,
          isUnavailable: override.isUnavailable,
          startTime: override.startTime?.slice(0, 5) ?? null,
          endTime: override.endTime?.slice(0, 5) ?? null,
          note: override.note ?? "",
        }))}
      />
    </div>
  );
}
