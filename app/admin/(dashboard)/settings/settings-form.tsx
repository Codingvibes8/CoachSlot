"use client";

import { CalendarCheck2, Loader2, Save, ShieldCheck, Sparkles, Unplug } from "lucide-react";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ActionToast, FieldError } from "@/components/admin/action-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { idleState } from "@/lib/action-state";
import { currentTimeInZone, TIMEZONE_SUGGESTIONS } from "@/lib/timezone-list";

import { saveTrainerSettings } from "./actions";
import { disconnectGoogleCalendar } from "./google-actions";

type Initial = {
  name: string;
  headline: string;
  bio: string;
  avatarUrl: string;
  timezone: string;
  cancellationWindowHours: number;
  minNoticeHours: number;
  slotIntervalMins: number;
};

type GoogleState = {
  configured: boolean;
  connected: boolean;
  email: string | null;
  calendarId: string | null;
};

export function SettingsForm({ initial, google }: { initial: Initial; google: GoogleState }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveTrainerSettings, idleState);

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [state.status, router]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr] lg:items-start">
      <form action={action} className="space-y-5">
        <section className="rounded-2xl border border-border bg-card/60 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            <h2 className="font-display text-lg font-semibold tracking-tight">Profile</h2>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Trainer name</Label>
              <Input id="name" name="name" defaultValue={initial.name} required />
              <FieldError errors={state.fieldErrors?.name} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="headline">Headline</Label>
              <Input
                id="headline"
                name="headline"
                defaultValue={initial.headline}
                maxLength={160}
                placeholder="One line that makes people want to train with you"
              />
              <FieldError errors={state.fieldErrors?.headline} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="bio">Bio</Label>
              <Textarea id="bio" name="bio" rows={6} defaultValue={initial.bio} />
              <FieldError errors={state.fieldErrors?.bio} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="avatarUrl">Avatar URL</Label>
              <Input
                id="avatarUrl"
                name="avatarUrl"
                type="url"
                defaultValue={initial.avatarUrl}
                placeholder="https://…/portrait.jpg"
              />
              <p className="text-[11px] text-muted-foreground">
                Optional. Without one, your initials become the mark.
              </p>
              <FieldError errors={state.fieldErrors?.avatarUrl} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card/60 p-5">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            <h2 className="font-display text-lg font-semibold tracking-tight">Booking rules</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="timezone">Timezone (IANA)</Label>
              <Input
                id="timezone"
                name="timezone"
                defaultValue={initial.timezone}
                list="timezone-options"
                required
              />
              <datalist id="timezone-options">
                {TIMEZONE_SUGGESTIONS.map((zone) => (
                  <option key={zone} value={zone} />
                ))}
              </datalist>
              <p className="text-[11px] text-muted-foreground">
                Right now: {currentTimeInZone(initial.timezone)} · weekly hours and overrides are
                interpreted here.
              </p>
              <FieldError errors={state.fieldErrors?.timezone} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="minNoticeHours">Minimum notice (hours)</Label>
              <Input
                id="minNoticeHours"
                name="minNoticeHours"
                type="number"
                min="0"
                max="168"
                defaultValue={initial.minNoticeHours}
                required
              />
              <p className="text-[11px] text-muted-foreground">No bookings inside this window.</p>
              <FieldError errors={state.fieldErrors?.minNoticeHours} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cancellationWindowHours">Cancellation window (hours)</Label>
              <Input
                id="cancellationWindowHours"
                name="cancellationWindowHours"
                type="number"
                min="0"
                max="336"
                defaultValue={initial.cancellationWindowHours}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Paid refunds are issued outside this window.
              </p>
              <FieldError errors={state.fieldErrors?.cancellationWindowHours} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="slotIntervalMins">Slot spacing (minutes)</Label>
              <Input
                id="slotIntervalMins"
                name="slotIntervalMins"
                type="number"
                min="5"
                max="60"
                step="5"
                defaultValue={initial.slotIntervalMins}
                required
              />
              <p className="text-[11px] text-muted-foreground">
                Start-time granularity offered to clients.
              </p>
              <FieldError errors={state.fieldErrors?.slotIntervalMins} />
            </div>
          </div>
        </section>

        <div className="flex items-center justify-end gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
            {pending ? "Saving…" : "Save settings"}
          </Button>
        </div>

        <ActionToast state={state} />
      </form>

      <GoogleCalendarCard google={google} />
    </div>
  );
}

function GoogleCalendarCard({ google }: { google: GoogleState }) {
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("google");
    if (!result) return;

    if (result === "connected") toast.success("Google Calendar connected.");
    else if (result === "denied") toast.error("Google Calendar connection was cancelled.");
    else if (result === "unconfigured")
      toast.error("Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google Calendar.");
    else if (result === "error")
      toast.error("Google Calendar could not be connected. Check the server logs.");

    router.replace("/admin/settings");
  }, [router]);

  return (
    <section className="rounded-2xl border border-border bg-card/60 p-5">
      <div className="mb-4 flex items-center gap-2">
        <CalendarCheck2 className="size-4 text-primary" />
        <h2 className="font-display text-lg font-semibold tracking-tight">Google Calendar</h2>
      </div>

      {google.connected ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge variant="success">Connected</Badge>
            <span className="truncate text-[12px] text-muted-foreground">
              {google.email ?? "Calendar access granted"}
            </span>
          </div>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Busy events hide slots on the storefront. Confirmed sessions are written to{" "}
            <span className="font-mono text-[11px] text-foreground/80">{google.calendarId ?? "primary"}</span>{" "}
            and removed if a client cancels.
          </p>
          <form action={disconnectGoogleCalendar}>
            <Button type="submit" variant="outline" size="sm">
              <Unplug className="size-3.5" /> Disconnect
            </Button>
          </form>
        </div>
      ) : google.configured ? (
        <div className="space-y-4">
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Connect the calendar you actually live in. Busy events will block client slots, and
            confirmed sessions appear automatically.
          </p>
          <Button asChild size="sm">
            <a href="/api/admin/google/connect">
              <CalendarCheck2 className="size-3.5" /> Connect Google Calendar
            </a>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Badge variant="outline">Not configured</Badge>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            Add <span className="font-mono text-[11px]">GOOGLE_CLIENT_ID</span> and{" "}
            <span className="font-mono text-[11px]">GOOGLE_CLIENT_SECRET</span> to your environment,
            then reload this page to connect a calendar.
          </p>
        </div>
      )}

      <div className="mt-5 border-t border-border pt-4">
        <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
          How sync works
        </p>
        <ul className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-muted-foreground">
          <li>• Free/busy is checked for the requested day before slots are offered.</li>
          <li>• Confirmed bookings create an event with the client as attendee.</li>
          <li>• Reschedules update the event; cancellations delete it.</li>
        </ul>
      </div>
    </section>
  );
}
