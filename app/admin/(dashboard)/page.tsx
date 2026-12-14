import Link from "next/link";
import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CirclePoundSterling,
  Clock3,
  Layers,
  Plus,
  TimerReset,
  TriangleAlert,
} from "lucide-react";

import { StatusBadge } from "@/components/admin/status-badge";
import { Button } from "@/components/ui/button";
import { getDashboardData } from "@/lib/admin-queries";
import { getTrainerSettings } from "@/lib/settings";
import { formatMoney, formatTimeInZone } from "@/lib/utils";
import { getLocalParts } from "@/lib/time";
import { cn } from "@/lib/utils";

export default async function AdminOverviewPage() {
  const settings = await getTrainerSettings();
  const data = await getDashboardData(settings);
  const hour = getLocalParts(new Date(), settings.timezone).hour;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = settings.name.split(" ")[0];

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="label-mono">{data.todayLabel}</span>
          <h1 className="font-display mt-2 text-[clamp(1.9rem,4vw,2.9rem)] leading-[1] font-semibold tracking-[-0.04em]">
            {greeting}, {firstName}.
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.todayBookings.length === 0
              ? "No sessions on the books today. A good day to sharpen the offer."
              : `${data.todayBookings.length} session${data.todayBookings.length === 1 ? "" : "s"} today — first at ${formatTimeInZone(data.todayBookings[0].booking.startTimeUtc, settings.timezone)}.`}
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/bookings?new=1">
              <Plus className="size-3.5" /> Booking
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/availability">
              <Clock3 className="size-3.5" /> Open hours
            </Link>
          </Button>
        </div>
      </div>

      {data.pendingCount > 0 && (
        <Link
          href="/admin/bookings"
          className="flex items-center gap-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-[13px] text-amber-100 transition hover:bg-amber-400/[0.1]"
        >
          <TimerReset className="size-4 shrink-0 text-amber-300" />
          <span className="flex-1">
            {data.pendingCount} paid checkout{data.pendingCount === 1 ? "" : "s"} still pending. Slots
            release automatically after 10 minutes.
          </span>
          <ArrowUpRight className="size-4 opacity-60" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Next 7 days"
          value={String(data.weekSessions)}
          hint="sessions booked"
          icon={CalendarDays}
        />
        <StatCard
          label="Booked value"
          value={formatMoney(data.weekValueCents)}
          hint="next 7 days"
          icon={CirclePoundSterling}
          accent
        />
        <StatCard
          label="Active services"
          value={String(data.activeServices)}
          hint="on the storefront"
          icon={Layers}
        />
        <StatCard
          label="Pending holds"
          value={String(data.pendingCount)}
          hint="awaiting payment"
          icon={TimerReset}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="rounded-2xl border border-border bg-card/60">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight">Today</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Times shown in {settings.timezone.replace("_", " ")}
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/bookings">
                All bookings <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {data.todayBookings.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-5 py-14 text-center">
              <CalendarClock className="size-6 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">Nothing scheduled today.</p>
              <Link href="/admin/availability" className="text-[13px] text-primary hover:underline">
                Check your weekly hours
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.todayBookings.map(({ booking, service }) => (
                <li key={booking.id} className="flex items-center gap-4 px-5 py-3.5">
                  <div className="w-16 shrink-0 font-mono text-xs text-muted-foreground">
                    {formatTimeInZone(booking.startTimeUtc, settings.timezone)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{booking.clientName}</span>
                      <StatusBadge status={booking.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {service.title} · {service.durationMins} min
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-medium">
                      {service.priceCents === 0 ? "Free" : formatMoney(service.priceCents, service.currency)}
                    </div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">
                      {service.bufferMins}m buffer
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card/60 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold tracking-tight">The week ahead</h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                7 days
              </span>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {data.nextSevenDays.map((day) => (
                <div
                  key={day.date}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-lg border py-2.5",
                    day.count > 0
                      ? "border-primary/25 bg-primary/[0.07]"
                      : "border-border bg-white/[0.015]",
                  )}
                >
                  <span className="text-[10px] text-muted-foreground">{day.label.split(",")[0]}</span>
                  <span className="font-mono text-sm font-semibold">{day.label.split(" ")[1]}</span>
                  <span
                    className={cn(
                      "text-[10px]",
                      day.count > 0 ? "text-primary" : "text-muted-foreground/50",
                    )}
                  >
                    {day.count}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card/60 p-5">
            <h2 className="font-display text-lg font-semibold tracking-tight">Setup</h2>
            <ul className="mt-3 space-y-2.5 text-[13px]">
              <SetupRow done={data.activeServices > 0} label="Publish at least one service" href="/admin/services" />
              <SetupRow done={data.weekSessions > 0 || data.upcoming.length > 0} label="Take your first booking" href="/" />
              <SetupRow
                done={data.googleConnected}
                label={data.googleConnected ? "Google Calendar connected" : "Connect Google Calendar"}
                href="/admin/settings"
              />
            </ul>
            {!data.googleConnected && (
              <p className="mt-3 flex items-start gap-2 rounded-lg bg-white/[0.03] p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-300" />
                Until Google Calendar is connected, personal events will not block client slots.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 sm:p-5",
        accent ? "border-primary/25 bg-primary/[0.06]" : "border-border bg-card/60",
      )}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </span>
        <Icon className={cn("size-4", accent ? "text-primary" : "text-muted-foreground/60")} />
      </div>
      <div className="font-display mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">{value}</div>
      <div className="mt-1 text-[11px] text-muted-foreground">{hint}</div>
    </div>
  );
}

function SetupRow({ done, label, href }: { done: boolean; label: string; href: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-2.5 text-muted-foreground transition hover:text-foreground">
        <span
          className={cn(
            "flex size-4 items-center justify-center rounded-full border text-[9px]",
            done ? "border-primary bg-primary text-primary-foreground" : "border-border",
          )}
        >
          {done ? "✓" : ""}
        </span>
        <span className={done ? "line-through decoration-muted-foreground/40" : ""}>{label}</span>
      </Link>
    </li>
  );
}

