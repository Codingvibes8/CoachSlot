"use client";

import { AlertTriangle, CheckCircle2, Clock3, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/utils";
import { formatFullDateTime } from "@/lib/time";

type Status = "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED";

export function CheckoutStatus({
  bookingId,
  initialStatus,
  manageToken,
  startTimeUtc,
  amountCents,
  currency,
  serviceTitle,
  clientEmail,
}: {
  bookingId: string;
  initialStatus: Status;
  manageToken: string;
  startTimeUtc: string;
  amountCents: number;
  currency: string;
  serviceTitle: string;
  clientEmail: string;
}) {
  const [status, setStatus] = useState<Status>(
    initialStatus === "PENDING" ? "PENDING" : initialStatus,
  );
  const [attempts, setAttempts] = useState(0);
  const stopRef = useRef(false);

  useEffect(() => {
    if (initialStatus !== "PENDING") return;
    stopRef.current = false;

    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      if (stopRef.current) return;
      try {
        const response = await fetch(`/api/bookings/status?bookingId=${bookingId}`, {
          cache: "no-store",
        });
        if (response.ok) {
          const body = (await response.json()) as { status: Status };
          if (body.status !== "PENDING") {
            setStatus(body.status);
            return;
          }
        }
      } catch {
        // Transient polling failure — try again.
      }

      setAttempts((value) => value + 1);
      if (stopRef.current) return;
      timer = setTimeout(poll, 2500);
    }

    timer = setTimeout(poll, 1500);
    return () => {
      stopRef.current = true;
      clearTimeout(timer);
    };
  }, [bookingId, initialStatus, manageToken]);

  const start = new Date(startTimeUtc);
  const manageUrl = `/manage/${manageToken}`;
  const pendingTooLong = attempts > 36;

  if (status === "CONFIRMED" || status === "COMPLETED") {
    return (
      <Shell>
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <CheckCircle2 className="size-7" />
        </span>
        <h1 className="font-display mt-5 text-[clamp(1.8rem,5vw,2.6rem)] leading-[1.05] font-semibold tracking-[-0.04em]">
          Payment received. You&apos;re booked.
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          {serviceTitle} is locked in. A confirmation with a calendar invite is on its way to{" "}
          <span className="text-foreground">{clientEmail}</span>.
        </p>

        <Summary
          rows={[
            ["Session", serviceTitle],
            ["When", formatFullDateTime(start, Intl.DateTimeFormat().resolvedOptions().timeZone)],
            ["Paid", formatMoney(amountCents, currency)],
          ]}
        />

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link href={manageUrl}>Manage this booking</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Back to site</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  if (status === "CANCELLED") {
    return (
      <Shell>
        <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-amber-400/25 bg-amber-400/[0.08] text-amber-300">
          <AlertTriangle className="size-7" />
        </span>
        <h1 className="font-display mt-5 text-[clamp(1.8rem,5vw,2.6rem)] leading-[1.05] font-semibold tracking-[-0.04em]">
          The hold expired before payment cleared.
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          Your slot was released and the session was cancelled. If Stripe captured a payment, the webhook
          automatically issues a full refund — check your email for the receipt, or reply to your
          confirmation and we will sort it out.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link href="/#book">Pick a new time</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={manageUrl}>View booking</Link>
          </Button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <span className="mx-auto flex size-14 items-center justify-center rounded-full border border-primary/25 bg-primary/[0.08] text-primary">
        <Loader2 className="size-6 animate-spin" />
      </span>
      <h1 className="font-display mt-5 text-[clamp(1.8rem,5vw,2.6rem)] leading-[1.05] font-semibold tracking-[-0.04em]">
        Confirming your payment…
      </h1>
      <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
        Stripe is finalising the transaction and we are holding your slot. This usually takes a few
        seconds — keep this page open.
      </p>

      <Summary
        rows={[
          ["Session", serviceTitle],
          ["When", formatFullDateTime(start, Intl.DateTimeFormat().resolvedOptions().timeZone)],
          ["Total", formatMoney(amountCents, currency)],
        ]}
      />

      <div className="mt-6 flex items-center justify-center gap-2 text-[11.5px] text-muted-foreground">
        <Clock3 className="size-3.5" />
        Held for up to 10 minutes while checkout completes.
      </div>

      {pendingTooLong && (
        <div className="mt-5 rounded-xl border border-border bg-white/[0.02] p-4 text-[12px] leading-relaxed text-muted-foreground">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Mail className="size-3.5" /> Still waiting?
          </div>
          <p className="mt-1.5">
            Payment webhooks occasionally take longer. You can safely leave this page — the confirmation
            email and manage link will arrive once Stripe confirms. If nothing arrives in 15 minutes,
            reply to your receipt.
          </p>
          <Link href={manageUrl} className="mt-2 inline-block text-primary hover:underline">
            Open booking status →
          </Link>
        </div>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(216,248,75,0.1),transparent_65%)]" />
      <div className="w-full max-w-lg rounded-[1.5rem] border border-border bg-card/70 p-7 text-center sm:p-9">
        <Link href="/" className="mb-7 inline-flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
            CS
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.2em]">CoachSlot</span>
        </Link>
        {children}
      </div>
    </main>
  );
}

function Summary({ rows }: { rows: [string, string][] }) {
  return (
    <div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-white/[0.02] px-4 text-left">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-start justify-between gap-5 py-3">
          <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </span>
          <span className="text-right text-[12px] font-medium">{value}</span>
        </div>
      ))}
    </div>
  );
}
