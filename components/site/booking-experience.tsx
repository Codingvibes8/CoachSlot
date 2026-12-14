"use client";

import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Loader2,
  Lock,
  MapPin,
  Phone,
  ShieldCheck,
  Video,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatMoney, formatTimeInZone } from "@/lib/utils";

type ServiceView = {
  id: string;
  title: string;
  description: string;
  durationMins: number;
  priceCents: number;
  currency: string;
  bufferMins: number;
  locationType: "IN_PERSON" | "VIRTUAL" | "PHONE";
  locationDetails: string;
};

type OverrideInfo = {
  isUnavailable: boolean;
  startTime: string | null;
  endTime: string | null;
};

type Slot = {
  startTimeUtc: string;
  endTimeUtc: string;
  label: string;
  labelWithZone: string;
};

type Confirmation = {
  bookingId: string;
  manageUrl: string;
  startTimeUtc: string;
  endTimeUtc: string;
  serviceTitle: string;
  priceCents: number;
  currency: string;
  clientName: string;
};

const DAY_COUNT = 28;

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function weekdayOf(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function dayParts(date: string) {
  const value = new Date(`${date}T12:00:00Z`);
  return {
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(value),
    day: new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "UTC" }).format(value),
    month: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(value),
    long: new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(value),
  };
}

function LocationIcon({ type }: { type: ServiceView["locationType"] }) {
  if (type === "VIRTUAL") return <Video className="size-3.5" />;
  if (type === "PHONE") return <Phone className="size-3.5" />;
  return <MapPin className="size-3.5" />;
}

function locationLabel(type: ServiceView["locationType"]) {
  if (type === "VIRTUAL") return "Virtual";
  if (type === "PHONE") return "Phone";
  return "In person";
}

function periodOf(startTimeUtc: string, timezone: string) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: timezone }).format(
      new Date(startTimeUtc),
    ),
  );
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

export function BookingExperience({
  services,
  trainerName,
  timezone,
  today,
  openWeekdays,
  overrides,
  cancellationWindowHours,
  minNoticeHours,
}: {
  services: ServiceView[];
  trainerName: string;
  timezone: string;
  today: string;
  openWeekdays: number[];
  overrides: Record<string, OverrideInfo>;
  cancellationWindowHours: number;
  minNoticeHours: number;
}) {
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [date, setDate] = useState<string>(() => {
    for (let index = 0; index < DAY_COUNT; index += 1) {
      const candidate = addDays(today, index);
      const override = overrides[candidate];
      if (override?.isUnavailable) continue;
      if (override?.startTime || openWeekdays.includes(weekdayOf(candidate))) return candidate;
    }
    return today;
  });
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [clientTimezone, setClientTimezone] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [copied, setCopied] = useState(false);

  const detailsRef = useRef<HTMLDivElement>(null);
  const service = services.find((item) => item.id === serviceId) ?? services[0] ?? null;

  const days = useMemo(
    () => Array.from({ length: DAY_COUNT }, (_, index) => addDays(today, index)),
    [today],
  );

  useEffect(() => {
    setClientTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  }, []);

  useEffect(() => {
    if (!serviceId || !date) return;
    const controller = new AbortController();
    setLoadingSlots(true);
    setSlotsError(null);

    fetch(
      `/api/availability?serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(date)}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "Could not load times.");
        return body as { slots: Slot[] };
      })
      .then((data) => {
        setSlots(data.slots);
        setSelectedSlot(null);
      })
      .catch((fetchError: Error) => {
        if (fetchError.name === "AbortError") return;
        setSlots([]);
        setSlotsError(fetchError.message);
      })
      .finally(() => setLoadingSlots(false));

    return () => controller.abort();
  }, [serviceId, date, refreshKey]);

  const groupedSlots = useMemo(() => {
    const groups = new Map<string, Slot[]>();
    for (const slot of slots) {
      const period = periodOf(slot.startTimeUtc, timezone);
      groups.set(period, [...(groups.get(period) ?? []), slot]);
    }
    return Array.from(groups.entries());
  }, [slots, timezone]);

  const chosenDate = dayParts(date);

  function isDayOpen(candidate: string) {
    const override = overrides[candidate];
    if (override?.isUnavailable) return false;
    if (override?.startTime && override?.endTime) return true;
    return openWeekdays.includes(weekdayOf(candidate));
  }

  function pickService(id: string) {
    setServiceId(id);
    setSelectedSlot(null);
    setConfirmation(null);
    setError(null);
    document.getElementById("book")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function pickSlot(slot: Slot) {
    setSelectedSlot(slot);
    setError(null);
    setFieldErrors({});
    if (window.innerWidth < 1024) {
      window.setTimeout(() => detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!service || !selectedSlot || submitting) return;

    const formData = new FormData(event.currentTarget);
    setSubmitting(true);
    setError(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: service.id,
          startTimeUtc: selectedSlot.startTimeUtc,
          clientName: formData.get("clientName"),
          clientEmail: formData.get("clientEmail"),
          clientPhone: formData.get("clientPhone") || undefined,
          intakeNotes: formData.get("intakeNotes") || undefined,
          clientTimezone:
            clientTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
        }),
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Something went wrong. Please try again.");
        setFieldErrors(body.issues ?? {});
        if (response.status === 409) {
          setSelectedSlot(null);
          setRefreshKey((value) => value + 1);
        }
        return;
      }

      if (body.checkoutUrl) {
        window.location.assign(body.checkoutUrl);
        return;
      }

      setConfirmation({
        bookingId: body.bookingId,
        manageUrl: body.manageUrl,
        startTimeUtc: body.startTimeUtc,
        endTimeUtc: body.endTimeUtc,
        serviceTitle: body.service?.title ?? service.title,
        priceCents: body.service?.priceCents ?? service.priceCents,
        currency: body.service?.currency ?? service.currency,
        clientName: String(formData.get("clientName") ?? ""),
      });
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function copyManageLink() {
    if (!confirmation) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${confirmation.manageUrl}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy the link — select it manually.");
    }
  }

  function resetFlow() {
    setConfirmation(null);
    setSelectedSlot(null);
    setError(null);
    setFieldErrors({});
    setRefreshKey((value) => value + 1);
  }

  if (services.length === 0) {
    return (
      <section id="book" className="mx-auto max-w-6xl scroll-mt-20 px-8 py-20">
        <div className="rounded-3xl border border-dashed border-border px-6 py-20 text-center">
          <CalendarDays className="mx-auto size-7 text-muted-foreground/50" />
          <h2 className="font-display mt-4 text-2xl font-semibold tracking-tight">Booking opens soon.</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            {trainerName} is putting the final touches on the session menu. Check back shortly.
          </p>
        </div>
      </section>
    );
  }

  return (
    <>
      {/* Sessions */}
      <section id="sessions" className="mx-auto max-w-6xl scroll-mt-20 px-8 py-20">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="label-mono">Sessions</span>
            <h2 className="font-display mt-3 text-[clamp(2rem,4vw,3.2rem)] leading-[1] font-semibold tracking-[-0.04em]">
              Choose your work.
            </h2>
          </div>
          <p className="max-w-xs text-[13px] leading-relaxed text-muted-foreground">
            Every session is one-on-one. Pick a format, then a time that actually fits your week.
          </p>
        </div>

        <div className="mt-8 grid gap-3 md:grid-cols-3">
          {services.map((item, index) => {
            const selected = item.id === serviceId;
            return (
              <article
                key={item.id}
                className={cn(
                  "group relative flex flex-col overflow-hidden rounded-2xl border bg-card/55 p-5 transition",
                  selected
                    ? "border-primary/45 bg-primary/[0.055]"
                    : "border-border hover:border-white/20 hover:bg-card",
                )}
              >
                {index === 0 && (
                  <span className="absolute right-4 top-4">
                    <Badge variant="success" className="text-[9px]">
                      Most popular
                    </Badge>
                  </span>
                )}
                <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                  {String(index + 1).padStart(2, "0")} · {locationLabel(item.locationType)}
                </div>
                <h3 className="font-display mt-3 pr-14 text-xl font-semibold tracking-tight">{item.title}</h3>
                <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-muted-foreground">
                  {item.description || "A focused one-on-one session built around your goals."}
                </p>

                <div className="my-5 flex items-end justify-between border-y border-border/70 py-3">
                  <div>
                    <div className="text-[22px] leading-none font-semibold tracking-tight">
                      {item.priceCents === 0 ? "Free" : formatMoney(item.priceCents, item.currency)}
                    </div>
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      {item.durationMins} minutes · {item.bufferMins}m reset between sessions
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <LocationIcon type={item.locationType} />
                    <span className="max-w-[7rem] truncate">
                      {item.locationDetails || locationLabel(item.locationType)}
                    </span>
                  </div>
                </div>

                <Button
                  type="button"
                  variant={selected ? "default" : "outline"}
                  className="mt-auto w-full"
                  onClick={() => pickService(item.id)}
                >
                  {selected ? <Check className="size-4" /> : null}
                  {selected ? "Selected — pick a time" : "Book this session"}
                  <ArrowRight className="size-3.5" />
                </Button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Booking panel */}
      <section id="book" className="mx-auto max-w-6xl scroll-mt-16 px-8 pb-24">
        <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card/65 shadow-2xl">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <div>
              <span className="label-mono">Booking</span>
              <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                Pick a time. Show up. Get stronger.
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Lock className="size-3.5 text-primary" />
              Guest booking · no account needed
            </div>
          </div>

          <div className="grid lg:grid-cols-[1.55fr_1fr]">
            <div className="border-b border-border p-5 sm:p-7 lg:border-b-0 lg:border-r">
              {confirmation ? (
                <ConfirmationPanel
                  confirmation={confirmation}
                  timezone={timezone}
                  trainerName={trainerName}
                  copied={copied}
                  onCopy={copyManageLink}
                  onReset={resetFlow}
                />
              ) : (
                <div className="space-y-8">
                  {/* Service */}
                  <div>
                    <StepLabel step="01" title="Session" hint="What are we doing?" />
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      {services.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setServiceId(item.id);
                            setSelectedSlot(null);
                            setError(null);
                          }}
                          className={cn(
                            "rounded-xl border px-3 py-2.5 text-left transition",
                            item.id === serviceId
                              ? "border-primary/50 bg-primary/[0.08]"
                              : "border-border bg-white/[0.015] hover:border-white/25",
                          )}
                        >
                          <span className="block truncate text-[12px] font-medium">{item.title}</span>
                          <span className="mt-0.5 block text-[10px] text-muted-foreground">
                            {item.durationMins} min ·{" "}
                            {item.priceCents === 0 ? "Free" : formatMoney(item.priceCents, item.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Date + time */}
                  <div>
                    <StepLabel step="02" title="Date & time" hint={`Shown in ${timezone.replace("_", " ")}`} />
                    <div className="scrollbar-none -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
                      {days.map((candidate) => {
                        const parts = dayParts(candidate);
                        const open = isDayOpen(candidate);
                        const selected = candidate === date;
                        return (
                          <button
                            key={candidate}
                            type="button"
                            disabled={!open}
                            aria-pressed={selected}
                            onClick={() => setDate(candidate)}
                            className={cn(
                              "flex w-[58px] shrink-0 flex-col items-center rounded-xl border py-2.5 transition",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : open
                                  ? "border-border bg-white/[0.02] hover:border-white/30"
                                  : "cursor-not-allowed border-border/50 bg-transparent opacity-35",
                            )}
                          >
                            <span className={cn("text-[9px] uppercase tracking-[0.1em]", selected ? "text-primary-foreground/70" : "text-muted-foreground")}>
                              {parts.weekday}
                            </span>
                            <span className="mt-0.5 text-[17px] font-semibold leading-none">{parts.day}</span>
                            <span className={cn("mt-1 text-[9px]", selected ? "text-primary-foreground/70" : "text-muted-foreground")}>
                              {parts.month}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-4">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[12px] font-medium">{chosenDate.long}</p>
                        {clientTimezone && clientTimezone !== timezone && (
                          <p className="text-[10px] text-muted-foreground">Your timezone: {clientTimezone}</p>
                        )}
                      </div>

                      {loadingSlots ? (
                        <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                          {Array.from({ length: 8 }).map((_, index) => (
                            <div key={index} className="h-9 animate-pulse rounded-lg bg-white/[0.05]" />
                          ))}
                        </div>
                      ) : slotsError ? (
                        <div className="mt-3 rounded-xl border border-red-400/20 bg-red-400/[0.05] px-3.5 py-3 text-[12px] text-red-200">
                          {slotsError}{" "}
                          <button
                            type="button"
                            className="underline underline-offset-2"
                            onClick={() => setRefreshKey((value) => value + 1)}
                          >
                            Retry
                          </button>
                        </div>
                      ) : slots.length === 0 ? (
                        <div className="mt-3 rounded-xl border border-dashed border-border px-4 py-6 text-center">
                          <p className="text-[12px] text-muted-foreground">
                            No open times on this date.
                          </p>
                          <p className="mt-1 text-[11px] text-muted-foreground/70">
                            Try another day — or book the free intro to talk it through.
                          </p>
                        </div>
                      ) : (
                        <div className="mt-3 space-y-3">
                          {groupedSlots.map(([period, periodSlots]) => (
                            <div key={period}>
                              <div className="mb-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground/80">
                                {period}
                              </div>
                              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                                {periodSlots.map((slot) => {
                                  const selected = selectedSlot?.startTimeUtc === slot.startTimeUtc;
                                  return (
                                    <button
                                      key={slot.startTimeUtc}
                                      type="button"
                                      aria-pressed={selected}
                                      onClick={() => pickSlot(slot)}
                                      className={cn(
                                        "h-9 rounded-lg border text-[12px] font-medium transition",
                                        selected
                                          ? "border-primary bg-primary text-primary-foreground"
                                          : "border-border bg-white/[0.02] hover:border-primary/50 hover:text-primary",
                                      )}
                                    >
                                      {slot.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground/70">
                        Online booking closes {minNoticeHours} hours before a start time. All times are
                        trainer-local ({timezone}).
                      </p>
                    </div>
                  </div>

                  {/* Details */}
                  <div ref={detailsRef}>
                    <StepLabel
                      step="03"
                      title="Your details"
                      hint={
                        selectedSlot
                          ? `${chosenDate.long} · ${selectedSlot.labelWithZone}`
                          : "Pick a time above to continue"
                      }
                    />

                    {selectedSlot ? (
                      <form onSubmit={submit} className="mt-4 space-y-4">
                        {error && (
                          <div className="rounded-xl border border-red-400/25 bg-red-400/[0.06] px-3.5 py-2.5 text-[12px] text-red-200">
                            {error}
                          </div>
                        )}

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label htmlFor="clientName">Name</Label>
                            <Input
                              id="clientName"
                              name="clientName"
                              autoComplete="name"
                              placeholder="Alex Rivera"
                              minLength={2}
                              maxLength={120}
                              required
                            />
                            <FieldError errors={fieldErrors.clientName} />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="clientEmail">Email</Label>
                            <Input
                              id="clientEmail"
                              name="clientEmail"
                              type="email"
                              autoComplete="email"
                              placeholder="alex@example.com"
                              maxLength={200}
                              required
                            />
                            <FieldError errors={fieldErrors.clientEmail} />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="clientPhone">
                            Phone <span className="text-muted-foreground">(optional)</span>
                          </Label>
                          <Input
                            id="clientPhone"
                            name="clientPhone"
                            type="tel"
                            autoComplete="tel"
                            placeholder="+1 555 000 0000"
                            maxLength={40}
                          />
                          <FieldError errors={fieldErrors.clientPhone} />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="intakeNotes">
                            Anything I should know? <span className="text-muted-foreground">(optional)</span>
                          </Label>
                          <Textarea
                            id="intakeNotes"
                            name="intakeNotes"
                            rows={3}
                            maxLength={2000}
                            placeholder="Injuries, goals, what has not worked before…"
                          />
                          <FieldError errors={fieldErrors.intakeNotes} />
                        </div>

                        <div className="rounded-xl border border-border bg-white/[0.02] px-3.5 py-3">
                          <div className="flex items-center justify-between gap-3 text-[12px]">
                            <span className="text-muted-foreground">
                              {confirmation ? "" : `${service?.title} · ${selectedSlot.labelWithZone}`}
                            </span>
                            <span className="font-semibold">
                              {service ? (service.priceCents === 0 ? "Free" : formatMoney(service.priceCents, service.currency)) : ""}
                            </span>
                          </div>
                          <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/80">
                            {service && service.priceCents > 0
                              ? "You will be redirected to Stripe. This slot is held for 10 minutes while you pay."
                              : "Confirmed immediately. A calendar invite lands in your inbox."}
                          </p>
                        </div>

                        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                          {submitting ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : service && service.priceCents > 0 ? (
                            <Lock className="size-4" />
                          ) : (
                            <CheckCircle2 className="size-4" />
                          )}
                          {submitting
                            ? "Booking…"
                            : service && service.priceCents > 0
                              ? `Continue to payment · ${formatMoney(service.priceCents, service.currency)}`
                              : "Confirm free session"}
                        </Button>

                        <p className="text-center text-[10px] leading-relaxed text-muted-foreground/70">
                          By booking you agree to the cancellation policy: cancel at least{" "}
                          {cancellationWindowHours} hours ahead for a full refund on paid sessions.
                        </p>
                      </form>
                    ) : (
                      <div className="mt-3 rounded-xl border border-dashed border-border px-4 py-6 text-center text-[12px] text-muted-foreground">
                        Select a time and your details form appears here.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Summary rail */}
            <aside className="bg-white/[0.015] p-5 sm:p-7">
              <div className="lg:sticky lg:top-24">
                <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                  Your session
                </div>

                <div className="mt-3 space-y-2.5">
                  <SummaryRow label="Service" value={service?.title ?? "Choose a session"} />
                  <SummaryRow label="Length" value={service ? `${service.durationMins} minutes` : "—"} />
                  <SummaryRow
                    label="When"
                    value={
                      selectedSlot
                        ? `${chosenDate.weekday} ${chosenDate.month} ${chosenDate.day} · ${selectedSlot.label}`
                        : "Pick a date and time"
                    }
                  />
                  <SummaryRow
                    label="Where"
                    value={
                      service
                        ? service.locationDetails || locationLabel(service.locationType)
                        : "—"
                    }
                  />
                  <SummaryRow label="Coach" value={trainerName} />
                </div>

                <div className="mt-5 flex items-end justify-between border-t border-border pt-4">
                  <span className="text-[11px] text-muted-foreground">Total</span>
                  <span className="font-display text-2xl font-semibold tracking-tight">
                    {service ? (service.priceCents === 0 ? "Free" : formatMoney(service.priceCents, service.currency)) : "—"}
                  </span>
                </div>

                <div className="mt-6 space-y-3 text-[11px] leading-relaxed text-muted-foreground">
                  <p className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    Cancel or move your booking up to {cancellationWindowHours}h ahead with the private link
                    in your confirmation email.
                  </p>
                  <p className="flex items-start gap-2">
                    <Clock3 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    Sessions run on {timezone.replace("_", " ")} time — the invite adapts to your calendar.
                  </p>
                  {service && service.bufferMins > 0 && (
                    <p className="flex items-start gap-2">
                      <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      A {service.bufferMins}-minute reset is reserved after your session, so nothing runs
                      late.
                    </p>
                  )}
                </div>

                <div className="mt-6 rounded-xl border border-border bg-background/40 p-3.5">
                  <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
                    Good to know
                  </div>
                  <ul className="mt-2 space-y-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
                    <li>• No account, no app download.</li>
                    <li>• Instant email confirmation with .ics invite.</li>
                    <li>• Card details never touch this site.</li>
                  </ul>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </>
  );
}

function StepLabel({ step, title, hint }: { step: string; title: string; hint: string }) {
  return (
    <div className="flex items-baseline gap-2.5">
      <span className="font-mono text-[10px] text-primary">{step}</span>
      <h3 className="font-display text-lg font-semibold tracking-tight">{title}</h3>
      <span className="ml-auto hidden text-[10px] text-muted-foreground sm:block">{hint}</span>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 text-[12px]">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

function FieldError({ errors }: { errors?: string[] }) {
  if (!errors?.length) return null;
  return <p className="text-[11px] text-red-300">{errors[0]}</p>;
}

function ConfirmationPanel({
  confirmation,
  timezone,
  trainerName,
  copied,
  onCopy,
  onReset,
}: {
  confirmation: Confirmation;
  timezone: string;
  trainerName: string;
  copied: boolean;
  onCopy: () => void;
  onReset: () => void;
}) {
  const start = new Date(confirmation.startTimeUtc);
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: timezone,
  }).format(start);

  return (
    <div>
      <div className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <CheckCircle2 className="size-6" />
      </div>
      <h3 className="font-display mt-5 text-[clamp(1.8rem,4vw,2.6rem)] leading-[1] font-semibold tracking-[-0.04em]">
        You&apos;re booked, {confirmation.clientName.split(" ")[0]}.
      </h3>
      <p className="mt-3 max-w-md text-[13px] leading-relaxed text-muted-foreground">
        {confirmation.serviceTitle} on {dateLabel} at {formatTimeInZone(start, timezone)} with{" "}
        {trainerName}. A confirmation and calendar invite are on their way to your inbox.
      </p>

      <div className="mt-6 rounded-2xl border border-border bg-white/[0.02] p-4">
        <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
          Your private manage link
        </div>
        <div className="mt-2 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-black/30 px-3 py-2 font-mono text-[11px] text-foreground/80">
            {typeof window !== "undefined"
              ? `${window.location.origin}${confirmation.manageUrl}`
              : confirmation.manageUrl}
          </code>
          <Button type="button" variant="outline" size="icon-sm" onClick={onCopy} aria-label="Copy manage link">
            {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
          </Button>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
          Bookmark this page. It is the only key needed to reschedule or cancel — no login required.
        </p>
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Button asChild>
          <a href={confirmation.manageUrl}>Manage this booking</a>
        </Button>
        <Button type="button" variant="outline" onClick={onReset}>
          Book another session
        </Button>
      </div>
    </div>
  );
}
