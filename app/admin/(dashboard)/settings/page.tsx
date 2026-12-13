import { getTrainerSettings } from "@/lib/settings";
import { PageHeader } from "@/components/admin/page-header";

import { SettingsForm } from "./settings-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const settings = await getTrainerSettings();

  return (
    <div>
      <PageHeader
        eyebrow="Profile & policy"
        title="Settings"
        description="Everything clients see, plus the rules that protect your time."
      />
      <SettingsForm
        initial={{
          name: settings.name,
          headline: settings.headline,
          bio: settings.bio,
          avatarUrl: settings.avatarUrl ?? "",
          timezone: settings.timezone,
          cancellationWindowHours: settings.cancellationWindowHours,
          minNoticeHours: settings.minNoticeHours,
          slotIntervalMins: settings.slotIntervalMins,
        }}
        google={{
          configured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
          connected: Boolean(settings.googleRefreshToken),
          email: settings.googleAccountEmail,
          calendarId: settings.googleCalendarId,
        }}
      />
    </div>
  );
}
