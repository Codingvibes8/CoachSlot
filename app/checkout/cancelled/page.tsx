import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Checkout cancelled",
  robots: { index: false, follow: false },
};

export default async function CheckoutCancelledPage({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string }>;
}) {
  await searchParams;

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(216,248,75,0.08),transparent_65%)]" />
      <div className="w-full max-w-md rounded-2xl border border-border bg-card/60 p-8 text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full border border-border bg-white/[0.03] text-xl">
          ↩
        </div>
        <h1 className="font-display mt-5 text-2xl font-semibold tracking-tight">
          No charge — the slot is released.
        </h1>
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          Checkout was cancelled before payment, so nothing was charged. The time is back in the
          calendar. If you still want it, book again before someone else does.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link href="/#book">Pick a time</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Back to site</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
