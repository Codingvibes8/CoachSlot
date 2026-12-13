import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { isAdmin } from "@/lib/auth-guard";
import { getTrainerSettings } from "@/lib/settings";
import { redirect } from "next/navigation";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Trainer sign in" };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  const settings = await getTrainerSettings();

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-[radial-gradient(120%_100%_at_0%_0%,rgba(216,248,75,0.13),transparent_55%)] p-10 lg:flex">
        <div className="grain-overlay absolute inset-0" />
        <Link href="/" className="relative inline-flex items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground">
          <ArrowLeft className="size-4" />
          Back to booking
        </Link>

        <div className="relative max-w-lg">
          <span className="label-mono">Trainer console</span>
          <h1 className="font-display mt-5 text-[clamp(2.75rem,5vw,4.25rem)] leading-[0.92] font-semibold tracking-[-0.04em]">
            Your week,
            <br />
            <span className="text-primary">handled.</span>
          </h1>
          <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-muted-foreground">
            Services, hours, overrides, payments and calendar sync for {settings.name} — all in one
            quiet place.
          </p>
        </div>

        <div className="relative flex items-end justify-between text-xs text-muted-foreground">
          <span className="font-mono uppercase tracking-[0.18em]">CoachSlot / {new Date().getFullYear()}</span>
          <span className="flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-primary animate-pulse-dot" />
            Single-trainer instance
          </span>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <ArrowLeft className="size-3.5" /> Back to booking
            </Link>
          </div>
          <span className="label-mono">Admin access</span>
          <h2 className="font-display mt-3 text-3xl font-semibold tracking-tight">Sign in</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Protected by a single admin account. Clients never need a login.
          </p>

          <LoginForm />

          <p className="mt-8 border-t border-border pt-5 text-[11px] leading-relaxed text-muted-foreground">
            Sessions expire after 12 hours. There is exactly one trainer profile on this install.
          </p>
        </div>
      </div>
    </main>
  );
}
