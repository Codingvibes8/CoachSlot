"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CalendarX2,
  CheckCircle2,
  Clock3,
  Copy,
  Loader2,
  Mail,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn, formatMoney, formatTimeInZone } from "@/lib/utils";

type BookingState = {
  id: string;
  manageToken: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string | null;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";
  startTimeUtc: string;
  endTimeUtc: string;
  amountCents: number;
  currency: string;
  cancellationReason: string | null;
  hasPayment: boolean;
  refundIssued: boolean;
};

type ServiceState = {
  id: string;
  title: string;
  durationMins: number;
  locationType: string;
  locationDetails: string;
};

type Slot = { startTimeUtc: string; endTimeUtc: string; label: string; labelWithZone: string };

const DAY_COUNT = 42;

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function ManageBooking({
  booking,
  service,
  trainer,
  policy,
  today,
}: {
  booking: BookingState;
  service: ServiceState;
  trainer: { name: string; timezone: string };
  policy: {
    cancellationWindowHours: number;
    refundEligibleAtLoad: boolean;
    refundDeadlineIso: string;
  };
  today: string;
}) {
  const [status, setStatus] = useState<BookingState["status"]>(booking.status);
  const [startTimeUtc, setStartTimeUtc] = useState(booking.startTimeUtc);
  const [endTimeUtc, setEndTimeUtc] = useState(booking.endTimeUtc);
  const [refundIssued, setRefundIssued] = useState(booking.refundIssued);
  const [panel, setPanel] = useState<"none" | "reschedule" | "cancel">("none");
  const [banner, setBanner] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const start = new Date(startTimeUtc);
  const end = new Date(endTimeUtc);
  const isCancelled = status === "CANCELLED";
  const isCompleted = status === "COMPLETED";
  const isPast = start.getTime() <= Date.now();
  const canManage = !isCancelled && !isCompleted && !isPast;

  const refundEligible = useMemo(() => {
    if (!booking.hasPayment || booking.amountCents === 0) return false;
    const deadline = new Date(startTimeUtc).getTime() - policy.cancellationWindowHours * 60 * 60_000;
    return Date.now() <= deadline;
  }, [booking.amountCents, booking.hasPayment, policy.cancellationWindowHours, startTimeUtc]);

  const dateLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: trainer.timezone,
  }).format(start);

  const manageUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/manage/${booking.manageToken}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(manageUrl);
      toast.success("Manage link copied.");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  function onCancelled(refunded: boolean) {
    setStatus("CANCELLED");
    setRefundIssued(refunded);
    setPanel("none");
    setBanner({
      tone: "success",
      text: refunded
        ? "Cancelled. Your refund has been issued and will land back in 5–10 business days."
        : "Cancelled. The slot is back in the calendar.",
    });
  }

  function onRescheduled(newStart: string, newEnd: string) {
    setStartTimeUtc(newStart);
    setEndTimeUtc(newEnd);
    setPanel("none");
    setBanner({
      tone: "success",
      text: `Moved to ${new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        timeZone: trainer.timezone,
      }).format(new Date(newStart))} at ${formatTimeInZone(new Date(newStart), trainer.timezone)}.`,
    });
  }

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_-5%,rgba(216,248,75,0.09),transparent_60%)]" />
      </div>

      <header className="border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
              CS
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.22em]">CoachSlot</span>
          </Link>
          <Link
            href="/"
            className="flex items-center gap-1.5 text-[12px] text-muted-foreground transition hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Back to site
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label-mono">Manage booking</span>
          <StatusBadge status={status} />
          {isCancelled && booking.cancellationReason && (
            <Badge variant="outline" className="text-[9px]">
              {booking.cancellationReason === "hold-expired"
                ? "hold expired"
                : booking.cancellationReason === "payment-failed"
                  ? "checkout not completed"
                  : booking.cancellationReason === "admin"
                    ? "cancelled by trainer"
                    : "cancelled by you"}
            </Badge>
          )}
        </div>

        <h1 className="font-display mt-3 text-[clamp(2rem,5vw,3.2rem)] leading-[1] font-semibold tracking-[-0.04em]">
          {isCancelled ? "This session is cancelled." : `Hi ${booking.clientName.split(" ")[0]}.`}
        </h1>
        <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
          {isCancelled
            ? "The time has been released. You are welcome to book another session whenever you are ready."
            : isCompleted
              ? "This session is complete. Nice work showing up."
              : "Everything about your session lives here — move it, cancel it, or check the details. No login needed."}
        </p>

        {banner && (
          <div
            className={cn(
              "mt-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[12.5px]",
              banner.tone === "success"
                ? "border-primary/25 bg-primary/[0.07] text-primary"
                : "border-red-400/25 bg-red-400/[0.06] text-red-200",
            )}
          >
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        {status === "PENDING" && (
          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/[0.06] px-4 py-3 text-[12.5px] text-amber-100">
            <Clock3 className="mt-0.5 size-4 shrink-0" />
            <span>
              Payment is still pending. If you just completed checkout, give it a moment and refresh —
              this page updates as soon as Stripe confirms. Holds release automatically after 10 minutes.
            </span>
          </div>
        )}

        <section className="mt-6 overflow-hidden rounded-2xl border border-border bg-card/60">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border p-5 sm:p-6">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                {dateLabel}
              </div>
              <div className="font-display mt-1.5 text-3xl font-semibold tracking-tight sm:text-4xl">
                {formatTimeInZone(start, trainer.timezone)}
                <span className="text-muted-foreground/80"> – {formatTimeInZone(end, trainer.timezone)}</span>
              </div>
              <div className="mt-1.5 text-[12px] text-muted-foreground">
                {trainer.timezone.replace("_", " ")} · with {trainer.name}
              </div>
            </div>
            <div className="text-right">
              <div className="text-lg font-semibold">
                {booking.amountCents === 0 ? "Free" : formatMoney(booking.amountCents, booking.currency)}
              </div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {booking.amountCents === 0 ? "intro session" : booking.hasPayment ? "paid online" : "payment pending"}
              </div>
            </div>
          </div>

          <div className="grid gap-px bg-border sm:grid-cols-2">
            <MetaCell label="Session" value={service.title} hint={`${service.durationMins} minutes`} icon={CalendarDays} />
            <MetaCell
              label="Where"
              value={
                service.locationDetails ||
                (service.locationType === "VIRTUAL"
                  ? "Video call"
                  : service.locationType === "PHONE"
                    ? "Phone call"
                    : "In-person session")
              }
              hint={service.locationType.replace("_", " ").toLowerCase()}
              icon={MapPin}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-5 py-3.5 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Mail className="size-3.5" /> {booking.clientEmail}
            </span>
            <button
              type="button"
              onClick={copyLink}
              className="flex items-center gap-1.5 transition hover:text-foreground"
            >
              <Copy className="size-3.5" /> Copy manage link
            </button>
          </div>
        </section>

        {canManage && (
          <section className="mt-5 rounded-2xl border border-border bg-card/40">
            <div className="border-b border-border px-5 py-4">
              <h2 className="font-display text-lg font-semibold tracking-tight">Need to change something?</h2>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                Move the session or cancel it. Paid bookings are refunded when you cancel at least{" "}
                {policy.cancellationWindowHours} hours ahead.
              </p>
            </div>

            {panel === "none" && (
              <div className="flex flex-col gap-2 p-4 sm:flex-row sm:p-5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPanel("reschedule");
                    setBanner(null);
                  }}
                >
                  <RefreshCw className="size-4" /> Reschedule
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="text-red-300 hover:bg-red-400/10 hover:text-red-200"
                  onClick={() => {
                    setPanel("cancel");
                    setBanner(null);
                  }}
                >
                  <CalendarX2 className="size-4" /> Cancel session
                </Button>
              </div>
            )}

            {panel === "reschedule" && (
              <ReschedulePanel
                manageToken={booking.manageToken}
                bookingId={booking.id}
                serviceId={service.id}
                timezone={trainer.timezone}
                today={today}
                currentStartUtc={startTimeUtc}
                onClose={() => setPanel("none")}
                onSuccess={onRescheduled}
              />
            )}

            {panel === "cancel" && (
              <CancelPanel
                manageToken={booking.manageToken}
                hasPayment={booking.hasPayment}
                amountCents={booking.amountCents}
                currency={booking.currency}
                refundEligible={refundEligible}
                policyHours={policy.cancellationWindowHours}
                startTimeUtc={startTimeUtc}
                timezone={trainer.timezone}
                onClose={() => setPanel("none")}
                onCancelled={onCancelled}
              />
            )}
          </section>
        )}

        {isPast && !isCancelled && !isCompleted && (
          <p className="mt-5 text-[12px] text-muted-foreground">
            This session has already started, so it can no longer be changed online. Reply to your
            confirmation email if something went wrong.
          </p>
        )}

        <div className="mt-8 rounded-2xl border border-border bg-white/[0.015] p-4">
          <div className="flex items-start gap-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <p>
              <span className="font-medium text-foreground">Cancellation policy.</span> Cancel at least{" "}
              {policy.cancellationWindowHours} hours before the start time for a full refund on paid
              sessions. Inside that window, sessions are non-refundable. Free sessions can be moved or
              cancelled any time before they begin.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="text-[12px] text-muted-foreground transition hover:text-foreground">
            ← Back to {trainer.name}
          </Link>
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground/60">
            Booking {booking.id.slice(0, 8)}
          </span>
        </div>
      </main>
    </div>
  );
}

function MetaCell({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="bg-card px-5 py-4">
      <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
        <Icon className="size-3" /> {label}
      </div>
      <div className="mt-1.5 truncate text-[13px] font-medium">{value}</div>
      <div className="mt-0.5 text-[10px] capitalize text-muted-foreground">{hint}</div>
    </div>
  );
}

function ReschedulePanel({
  manageToken,
  bookingId,
  serviceId,
  timezone,
  today,
  currentStartUtc,
  onClose,
  onSuccess,
}: {
  manageToken: string;
  bookingId: string;
  serviceId: string;
  timezone: string;
  today: string;
  currentStartUtc: string;
  onClose: () => void;
  onSuccess: (startIso: string, endIso: string) => void;
}) {
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Slot | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSelected(null);

    fetch(
      `/api/availability?serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(date)}&excludeBookingId=${encodeURIComponent(bookingId)}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "Could not load times.");
        return body as { slots: Slot[] };
      })
      .then((body) => setSlots(body.slots))
      .catch((fetchError: Error) => {
        if (fetchError.name === "AbortError") return;
        setSlots([]);
        setError(fetchError.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [bookingId, date, serviceId]);

  async function confirm() {
    if (!selected || saving) return;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(manageToken)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reschedule", startTimeUtc: selected.startTimeUtc }),
      });
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not move this booking. Pick another time.");
        if (response.status === 409) {
          setSelected(null);
          setSlots((current) =>
            current.filter((slot) => slot.startTimeUtc !== selected.startTimeUtc),
          );
        }
        return;
      }

      onSuccess(body.startTimeUtc, body.endTimeUtc);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-t border-border p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground">
            Move session
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Currently {formatTimeInZone(new Date(currentStartUtc), timezone)} ·{" "}
            {new Intl.DateTimeFormat("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              timeZone: timezone,
            }).format(new Date(currentStartUtc))}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="reschedule-date" className="text-[10px]">New date</Label>
            <Input
              id="reschedule-date"
              type="date"
              value={date}
              min={today}
              max={addDays(today, 60)}
              className="h-9 w-40"
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {Array.from({ length: 10 }).map((_, index) => (
            <div key={index} className="h-9 animate-pulse rounded-lg bg-white/[0.05]" />
          ))}
        </div>
      ) : error ? (
        <div className="mt-3 rounded-lg border border-red-400/25 bg-red-400/[0.06] px-3 py-2 text-[11.5px] text-red-200">
          {error}
        </div>
      ) : slots.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border px-3 py-4 text-center text-[11.5px] text-muted-foreground">
          No open times on this date. Try another day.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {slots.map((slot) => (
            <button
              key={slot.startTimeUtc}
              type="button"
              aria-pressed={selected?.startTimeUtc === slot.startTimeUtc}
              onClick={() => setSelected(slot)}
              className={cn(
                "h-9 rounded-lg border text-[12px] font-medium transition",
                selected?.startTimeUtc === slot.startTimeUtc
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-white/[0.02] hover:border-primary/50 hover:text-primary",
              )}
            >
              {slot.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Keep current time
        </Button>
        <Button type="button" size="sm" disabled={!selected || saving} onClick={confirm}>
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          {saving ? "Moving…" : "Confirm new time"}
        </Button>
      </div>
    </div>
  );
}

function CancelPanel({
  manageToken,
  hasPayment,
  amountCents,
  currency,
  refundEligible,
  policyHours,
  startTimeUtc,
  timezone,
  onClose,
  onCancelled,
}: {
  manageToken: string;
  hasPayment: boolean;
  amountCents: number;
  currency: string;
  refundEligible: boolean;
  policyHours: number;
  startTimeUtc: string;
  timezone: string;
  onClose: () => void;
  onCancelled: (refunded: boolean) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(manageToken)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(body.error ?? "Could not cancel this booking.");
        return;
      }

      onCancelled(Boolean(body.refunded));
      if (body.refundError) toast.error(body.refundError);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const refundSummary =
    amountCents === 0
      ? "This is a free session, so there is nothing to refund."
      : !hasPayment
        ? "No payment has been captured yet, so cancelling simply releases the slot."
        : refundEligible
          ? `You are outside the ${policyHours}-hour window, so a full refund of ${formatMoney(amountCents, currency)} will be issued.`
          : `You are inside the ${policyHours}-hour window, so this paid session is non-refundable.`;

  return (
    <div className="border-t border-border p-4 sm:p-5">
      <div className="rounded-xl border border-red-400/25 bg-red-400/[0.05] p-4">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-300" />
          <div>
            <p className="text-[13px] font-medium text-red-100">
              Cancel your session on{" "}
              {new Intl.DateTimeFormat("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                timeZone: timezone,
              }).format(new Date(startTimeUtc))}
              ?
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-red-100/75">{refundSummary}</p>
            <p className="mt-1 text-[11px] text-red-100/60">
              The time reopens for other clients immediately.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-400/30 bg-black/20 px-3 py-2 text-[11.5px] text-red-200">
            {error}
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Keep my session
          </Button>
          <Button type="button" variant="destructive" size="sm" disabled={saving} onClick={confirm}>
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <CalendarX2 className="size-3.5" />}
            {saving ? "Cancelling…" : "Yes, cancel it"}
          </Button>
        </div>
      </div>
    </div>
  );
}
