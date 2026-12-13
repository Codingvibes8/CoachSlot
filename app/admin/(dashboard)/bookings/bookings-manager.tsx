"use client";

import {
  CalendarPlus,
  Check,
  ChevronRight,
  Copy,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  User,
  X,
} from "lucide-react";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";

import { ActionToast, FieldError } from "@/components/admin/action-toast";
import { StatusBadge } from "@/components/admin/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { idleState } from "@/lib/action-state";
import { cn, formatMoney, formatTimeInZone } from "@/lib/utils";

import { cancelBookingAction, createManualBookingAction, markBookingCompleted } from "./actions";

type BookingItem = {
  id: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string | null;
  intakeNotes: string | null;
  startTimeUtc: string;
  endTimeUtc: string;
  status: string;
  amountCents: number;
  currency: string;
  manageToken: string;
  holdExpiresAt: string | null;
  cancellationReason: string | null;
  service: {
    id: string;
    title: string;
    durationMins: number;
    bufferMins: number;
    locationType: string;
    locationDetails: string | null;
  };
};

type ServiceOption = {
  id: string;
  title: string;
  durationMins: number;
  priceCents: number;
  currency: string;
  isActive: boolean;
};

export function BookingsManager({
  bookings,
  services,
  timezone,
  view,
  openNew,
}: {
  bookings: BookingItem[];
  services: ServiceOption[];
  timezone: string;
  view: "upcoming" | "past" | "all";
  openNew: boolean;
}) {
  const [selected, setSelected] = useState<BookingItem | null>(null);
  const [creating, setCreating] = useState(openNew);

  const grouped = useMemo(() => {
    const groups = new Map<string, BookingItem[]>();
    for (const booking of bookings) {
      const key = dateKey(booking.startTimeUtc, timezone);
      groups.set(key, [...(groups.get(key) ?? []), booking]);
    }
    return Array.from(groups.entries());
  }, [bookings, timezone]);

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-white/[0.03] p-1">
          {(["upcoming", "past", "all"] as const).map((tab) => (
            <Link
              key={tab}
              href={`/admin/bookings${tab === "upcoming" ? "" : `?view=${tab}`}`}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[12px] font-medium capitalize transition",
                view === tab
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab}
            </Link>
          ))}
        </div>

        <Button size="sm" onClick={() => setCreating(true)}>
          <CalendarPlus className="size-3.5" /> New booking
        </Button>
      </div>

      {bookings.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <p className="text-sm text-muted-foreground">
            {view === "past" ? "No past sessions yet." : "No bookings here yet."}
          </p>
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            Add a walk-in or phone booking
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([key, items]) => (
            <section key={key}>
              <div className="mb-2 flex items-baseline gap-2 px-1">
                <h2 className="font-display text-sm font-semibold tracking-tight">
                  {dateHeading(key, timezone)}
                </h2>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  {items.length} session{items.length === 1 ? "" : "s"}
                </span>
              </div>

              <div className="overflow-hidden rounded-2xl border border-border bg-card/50">
                {items.map((booking, index) => (
                  <button
                    key={booking.id}
                    type="button"
                    onClick={() => setSelected(booking)}
                    className={cn(
                      "group flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.035]",
                      index > 0 && "border-t border-border",
                    )}
                  >
                    <div className="w-14 shrink-0">
                      <div className="font-mono text-[12px] font-medium">
                        {formatTimeInZone(new Date(booking.startTimeUtc), timezone)}
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {booking.service.durationMins} min
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13px] font-medium">{booking.clientName}</span>
                        <StatusBadge status={booking.status} />
                        {booking.status === "CANCELLED" && booking.cancellationReason && (
                          <span className="text-[10px] text-muted-foreground">
                            {reasonLabel(booking.cancellationReason)}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {booking.service.title}
                        {booking.service.locationDetails ? ` · ${booking.service.locationDetails}` : ""}
                      </p>
                    </div>

                    <div className="hidden shrink-0 text-right sm:block">
                      <div className="text-[12px] font-medium">
                        {booking.service.id && booking.amountCents === 0
                          ? "Free"
                          : formatMoney(booking.amountCents, booking.currency)}
                      </div>
                      <div className="mt-0.5 text-[10px] capitalize text-muted-foreground">
                        {booking.status.toLowerCase()}
                      </div>
                    </div>

                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/50 transition group-hover:text-foreground" />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <BookingDetailsDialog
        booking={selected}
        timezone={timezone}
        onClose={() => setSelected(null)}
      />

      <ManualBookingDialog
        open={creating}
        services={services}
        timezone={timezone}
        onClose={() => setCreating(false)}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Booking details                               */
/* -------------------------------------------------------------------------- */

function BookingDetailsDialog({
  booking,
  timezone,
  onClose,
}: {
  booking: BookingItem | null;
  timezone: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [cancelState, cancelAction, cancelling] = useActionState(cancelBookingAction, idleState);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [refund, setRefund] = useState(true);
  const [copied, setCopied] = useState(false);
  const [completing, startCompleting] = useTransition();

  useEffect(() => {
    if (cancelState.status === "success") {
      setConfirmingCancel(false);
      onClose();
      router.refresh();
    }
  }, [cancelState, onClose, router]);

  useEffect(() => {
    setConfirmingCancel(false);
    setRefund(true);
  }, [booking?.id]);

  if (!booking) return null;

  const manageUrl =
    typeof window !== "undefined" ? `${window.location.origin}/manage/${booking.manageToken}` : "";
  const canCancel = booking.status === "CONFIRMED" || booking.status === "PENDING";
  const isPaid = booking.amountCents > 0;
  const isPast = new Date(booking.startTimeUtc).getTime() < Date.now();

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(manageUrl);
      setCopied(true);
      toast.success("Manage link copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the link manually.");
    }
  }

  return (
    <Dialog open={Boolean(booking)} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{booking.clientName}</DialogTitle>
            <StatusBadge status={booking.status} />
          </div>
          <DialogDescription>
            {booking.service.title} · {booking.service.durationMins} minutes
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border bg-white/[0.02] p-4">
          <div className="font-display text-lg font-semibold tracking-tight">
            {new Intl.DateTimeFormat("en-US", {
              weekday: "long",
              month: "long",
              day: "numeric",
              timeZone: timezone,
            }).format(new Date(booking.startTimeUtc))}
          </div>
          <div className="mt-0.5 text-[13px] text-muted-foreground">
            {formatTimeInZone(new Date(booking.startTimeUtc), timezone)} –{" "}
            {formatTimeInZone(new Date(booking.endTimeUtc), timezone)} · {timezone.replace("_", " ")}
          </div>
        </div>

        <div className="space-y-2.5 text-[13px]">
          <DetailRow icon={Mail} value={booking.clientEmail} href={`mailto:${booking.clientEmail}`} />
          {booking.clientPhone && (
            <DetailRow icon={Phone} value={booking.clientPhone} href={`tel:${booking.clientPhone}`} />
          )}
          <DetailRow
            icon={MapPin}
            value={booking.service.locationDetails ?? booking.service.locationType.replace("_", " ").toLowerCase()}
          />
          <DetailRow
            icon={User}
            value={
              booking.amountCents === 0
                ? "Free session"
                : `${formatMoney(booking.amountCents, booking.currency)} · ${isPaid ? "online" : "in person"}`
            }
          />
        </div>

        {booking.intakeNotes && (
          <div className="rounded-xl border border-border bg-white/[0.02] p-3.5">
            <div className="label-mono text-[9px]">Intake notes</div>
            <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/85">
              {booking.intakeNotes}
            </p>
          </div>
        )}

        <div className="rounded-xl border border-border bg-white/[0.02] p-3">
          <div className="label-mono text-[9px]">Client manage link</div>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
              /manage/{booking.manageToken}
            </code>
            <Button type="button" variant="ghost" size="icon-sm" onClick={copyLink} aria-label="Copy manage link">
              {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
            </Button>
          </div>
        </div>

        {confirmingCancel ? (
          <form action={cancelAction} className="space-y-3 rounded-xl border border-red-400/25 bg-red-400/[0.05] p-4">
            <input type="hidden" name="bookingId" value={booking.id} />
            <input type="hidden" name="refund" value={refund ? "true" : "false"} />
            <p className="text-[13px] font-medium text-red-100">
              Cancel {booking.clientName.split(" ")[0]}’s session?
            </p>
            <p className="text-[12px] leading-relaxed text-red-100/70">
              The slot reopens immediately and the client is emailed a cancellation with an updated
              calendar invite.
            </p>
            {isPaid && (
              <label className="flex items-center justify-between gap-3 rounded-lg bg-black/20 px-3 py-2">
                <span className="text-[12px] text-red-100">Refund the payment</span>
                <Switch checked={refund} onCheckedChange={setRefund} />
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmingCancel(false)}>
                Keep booking
              </Button>
              <Button type="submit" variant="destructive" size="sm" disabled={cancelling}>
                {cancelling ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {cancelling ? "Cancelling…" : "Cancel session"}
              </Button>
            </div>
          </form>
        ) : (
          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
            <div className="flex gap-2">
              <Button asChild variant="ghost" size="sm">
                <Link href={`mailto:${booking.clientEmail}`}>
                  <Mail className="size-3.5" /> Email
                </Link>
              </Button>
              {booking.status === "CONFIRMED" && isPast && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={completing}
                  onClick={() =>
                    startCompleting(async () => {
                      const data = new FormData();
                      data.set("bookingId", booking.id);
                      await markBookingCompleted(data);
                      toast.success("Marked completed.");
                      router.refresh();
                      onClose();
                    })
                  }
                >
                  <RefreshCw className="size-3.5" /> Complete
                </Button>
              )}
            </div>
            {canCancel ? (
              <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmingCancel(true)}>
                <X className="size-3.5" /> Cancel
              </Button>
            ) : (
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                Close
              </Button>
            )}
          </DialogFooter>
        )}

        <ActionToast state={cancelState} />
      </DialogContent>
    </Dialog>
  );
}

function DetailRow({
  icon: Icon,
  value,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  value: string;
  href?: string;
}) {
  const content = (
    <span className="flex items-center gap-2.5 text-foreground/85">
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{value}</span>
    </span>
  );

  return href ? (
    <a href={href} className="block transition hover:text-foreground">
      {content}
    </a>
  ) : (
    content
  );
}

/* -------------------------------------------------------------------------- */
/*                            Manual booking form                             */
/* -------------------------------------------------------------------------- */

type SlotOption = { startTimeUtc: string; label: string };

function ManualBookingDialog({
  open,
  services,
  timezone,
  onClose,
}: {
  open: boolean;
  services: ServiceOption[];
  timezone: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(createManualBookingAction, idleState);
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [date, setDate] = useState(() => todayKey(timezone));
  const [startTime, setStartTime] = useState("");
  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [sendEmail, setSendEmail] = useState(true);

  const selectedService = services.find((service) => service.id === serviceId);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
      router.refresh();
    }
  }, [state.status, onClose, router]);

  useEffect(() => {
    if (!open || !serviceId || !date) return;
    const controller = new AbortController();
    setLoadingSlots(true);
    setSlotError(null);

    fetch(`/api/admin/availability?serviceId=${serviceId}&date=${date}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? "Could not load slots");
        }
        return response.json() as Promise<{ slots: SlotOption[] }>;
      })
      .then((data) => {
        setSlots(data.slots);
        setStartTime((current) =>
          data.slots.some((slot) => slot.startTimeUtc === current)
            ? current
            : (data.slots[0]?.startTimeUtc ?? ""),
        );
      })
      .catch((error: Error) => {
        if (error.name === "AbortError") return;
        setSlots([]);
        setStartTime("");
        setSlotError(error.message);
      })
      .finally(() => setLoadingSlots(false));

    return () => controller.abort();
  }, [open, serviceId, date]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New booking</DialogTitle>
          <DialogDescription>
            For walk-ins and phone bookings. Times are {timezone.replace("_", " ")}.
          </DialogDescription>
        </DialogHeader>

        <form key={state.status === "success" ? "reset" : "form"} action={action} className="space-y-4">
          <input type="hidden" name="sendEmail" value={sendEmail ? "true" : "false"} />
          <input type="hidden" name="time" value={startTime} />

          <div className="space-y-2">
            <Label>Service</Label>
            <Select name="serviceId" value={serviceId} onValueChange={setServiceId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a service" />
              </SelectTrigger>
              <SelectContent>
                {services.map((service) => (
                  <SelectItem key={service.id} value={service.id}>
                    {service.title} · {service.durationMins}m
                    {service.isActive ? "" : " (hidden)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError errors={state.fieldErrors?.serviceId} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="manual-date">Date</Label>
              <Input
                id="manual-date"
                name="date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
              <FieldError errors={state.fieldErrors?.date} />
            </div>
            <div className="space-y-2">
              <Label>Start time</Label>
              <Select value={startTime} onValueChange={setStartTime} disabled={loadingSlots || slots.length === 0}>
                <SelectTrigger>
                  <SelectValue placeholder={loadingSlots ? "Loading…" : "Pick a slot"} />
                </SelectTrigger>
                <SelectContent>
                  {slots.map((slot) => (
                    <SelectItem key={slot.startTimeUtc} value={slot.startTimeUtc}>
                      {slot.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {slotError && <p className="text-[11px] text-red-300">{slotError}</p>}
              {!loadingSlots && !slotError && slots.length === 0 && (
                <p className="text-[11px] text-muted-foreground">No open slots that day.</p>
              )}
              <FieldError errors={state.fieldErrors?.time} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="manual-name">Client name</Label>
              <Input id="manual-name" name="clientName" required />
              <FieldError errors={state.fieldErrors?.clientName} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="manual-email">Email</Label>
              <Input id="manual-email" name="clientEmail" type="email" required />
              <FieldError errors={state.fieldErrors?.clientEmail} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="manual-phone">Phone (optional)</Label>
              <Input id="manual-phone" name="clientPhone" />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select name="status" defaultValue="CONFIRMED">
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CONFIRMED">Confirmed</SelectItem>
                  <SelectItem value="COMPLETED">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="manual-notes">Notes (optional)</Label>
            <Textarea id="manual-notes" name="intakeNotes" rows={2} />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] px-4 py-3">
            <div>
              <div className="text-[13px] font-medium">Email a confirmation</div>
              <div className="text-[11px] text-muted-foreground">
                Includes .ics invite and manage link
              </div>
            </div>
            <Switch checked={sendEmail} onCheckedChange={setSendEmail} />
          </div>

          {selectedService && (
            <div className="flex items-center justify-between rounded-xl bg-primary/[0.06] px-4 py-2.5 text-[12px]">
              <span className="text-muted-foreground">{selectedService.title}</span>
              <span className="font-medium">
                {selectedService.priceCents === 0
                  ? "Free"
                  : formatMoney(selectedService.priceCents, selectedService.currency)}
              </span>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !startTime}>
              {pending ? "Creating…" : "Create booking"}
            </Button>
          </DialogFooter>
        </form>

        <ActionToast state={state} />
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

function dateKey(iso: string, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function todayKey(timezone: string) {
  return dateKey(new Date().toISOString(), timezone);
}

function dateHeading(key: string, timezone: string) {
  const today = todayKey(timezone);
  const tomorrowDate = new Date(Date.now() + 24 * 60 * 60_000);
  const tomorrow = dateKey(tomorrowDate.toISOString(), timezone);

  const label = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${key}T12:00:00Z`));

  if (key === today) return `Today · ${label}`;
  if (key === tomorrow) return `Tomorrow · ${label}`;
  return label;
}

function reasonLabel(reason: string) {
  switch (reason) {
    case "hold-expired":
      return "hold expired";
    case "payment-failed":
      return "checkout failed";
    case "admin":
      return "by you";
    default:
      return "by client";
  }
}
