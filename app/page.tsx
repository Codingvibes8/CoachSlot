import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarCheck2, Clock3, MapPin, ShieldCheck, Sparkles, Star } from "lucide-react";

import { BookingExperience } from "@/components/site/booking-experience";
import { HeroStarfield } from "@/components/site/hero-starfield";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { availabilityOverrides, availabilityRules, services } from "@/lib/db/schema";
import { getTrainerSettings } from "@/lib/settings";
import { formatMoney, initials } from "@/lib/utils";
import { todayInZone } from "@/lib/time";
import { asc } from "drizzle-orm";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function locationFromTimezone(timezone: string) {
  if (timezone === "Europe/London") return "NW London, UK";
  const segment = timezone.split("/").pop() ?? timezone;
  return segment.replace(/_/g, " ");
}

function openDaysLabel(days: number[]) {
  if (days.length === 0) return "By appointment";
  if (days.length === 7) return "Every day";
  const sorted = [...days].sort((a, b) => a - b);
  const consecutive = sorted.every((day, index) => index === 0 || day === sorted[index - 1] + 1);
  if (sorted.length === 5 && sorted[0] === 1 && consecutive) return "Monday to Friday";
  if (sorted.length === 6 && sorted[0] === 1 && consecutive) return "Monday to Saturday";
  return sorted.map((day) => DAY_LABELS[day]).join(" · ");
}

export default async function StorefrontPage() {
  const [settings, rows, rules, overrides] = await Promise.all([
    getTrainerSettings(),
    db
      .select()
      .from(services)
      .orderBy(asc(services.sortOrder), asc(services.createdAt)),
    db.select().from(availabilityRules).orderBy(asc(availabilityRules.dayOfWeek)),
    db.select().from(availabilityOverrides).orderBy(asc(availabilityOverrides.date)),
  ]);

  const activeServices = rows.filter((service) => service.isActive);
  const openWeekdays = Array.from(new Set(rules.map((rule) => rule.dayOfWeek)));
  const todayForTrainer = todayInZone(settings.timezone);
  const freeIntro = activeServices.find((service) => service.priceCents === 0);
  const paidServices = activeServices.filter((service) => service.priceCents > 0);
  const startingPrice = paidServices.length
    ? Math.min(...paidServices.map((service) => service.priceCents))
    : null;
  const startingCurrency =
    paidServices.find((service) => service.priceCents === startingPrice)?.currency ?? "gbp";
  const openLabel = openDaysLabel(openWeekdays);
  const location = locationFromTimezone(settings.timezone);

  const overrideMap: Record<string, { isUnavailable: boolean; startTime: string | null; endTime: string | null }> = {};
  for (const override of overrides) {
    overrideMap[override.date] = {
      isUnavailable: override.isUnavailable,
      startTime: override.startTime?.slice(0, 5) ?? null,
      endTime: override.endTime?.slice(0, 5) ?? null,
    };
  }

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Ambient background */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(216,248,75,0.12),transparent_60%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.025)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.025)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      </div>

      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
              CS
            </span>
            <span className="font-mono text-[11px] tracking-[0.22em] uppercase">CoachSlot</span>
          </Link>
          <nav className="hidden items-center gap-7 text-[13px] text-muted-foreground md:flex">
            <a href="#sessions" className="transition hover:text-foreground">Sessions</a>
            <a href="#approach" className="transition hover:text-foreground">Approach</a>
            <a href="#faq" className="transition hover:text-foreground">FAQ</a>
          </nav>
          <Button asChild size="sm">
            <a href="#book">
              Book a session <ArrowRight className="size-3.5" />
            </a>
          </Button>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative isolate overflow-hidden">
          <HeroStarfield />
          <div className="relative mx-auto grid min-h-[calc(100svh-4rem)] w-full max-w-6xl items-center gap-10 px-8 py-12 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:py-10 xl:gap-16">
            <div className="animate-rise">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" className="gap-2">
                  <span className="size-1.5 animate-pulse-dot rounded-full bg-primary" />
                  Now booking
                </Badge>
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  {location} · {openLabel}
                </span>
              </div>

              <h1 className="font-display mt-6 text-[clamp(2.7rem,7.5vw,5.4rem)] leading-[0.93] font-semibold tracking-[-0.05em]">
                Train with
                <br />
                <span className="text-primary">intent.</span>
              </h1>

              <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-muted-foreground sm:text-base">
                {settings.headline ||
                  "One-on-one personal training built around your body, your schedule and the goals you actually care about."}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg">
                  <a href="#book">
                    Book your session <ArrowRight className="size-4" />
                  </a>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <a href="#approach">Meet {settings.name.split(" ")[0]}</a>
                </Button>
              </div>

              <div className="mt-8 hidden flex-wrap items-center gap-x-6 gap-y-3 text-[12px] text-muted-foreground sm:flex">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5 text-primary" /> 1:1 only
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock3 className="size-3.5 text-primary" /> {startingPrice !== null ? `${openLabel} · from ${formatMoney(startingPrice, startingCurrency)}` : "Flexible lengths"}
                </span>
                <span className="flex items-center gap-1.5">
                  <CalendarCheck2 className="size-3.5 text-primary" /> Instant confirmation
                </span>
              </div>
            </div>

            {/* 16:9 hero image */}
            <div className="relative animate-rise [animation-delay:120ms]">
              <div aria-hidden className="absolute -inset-5 -z-10 rounded-[2.5rem] bg-primary/[0.065] blur-2xl" />
              <div className="overflow-hidden rounded-[1.75rem] border border-border bg-card shadow-[0_40px_90px_-50px_rgba(0,0,0,0.95)]">
                <div className="relative aspect-video overflow-hidden bg-[linear-gradient(150deg,#26262b,#101013_60%)]">
                  <Image
                    src="/hero-trainer.jpg"
                    alt={`${settings.name} training with a cable machine`}
                    fill
                    priority
                    quality={85}
                    sizes="(min-width: 1024px) 34rem, calc(100vw - 4rem)"
                    className="object-cover"
                  />
                  <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10" />
                  <div className="absolute left-4 top-4">
                    <span className="rounded-full border border-white/15 bg-black/45 px-3 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-white/80 backdrop-blur">
                      {location}
                    </span>
                  </div>
                  {freeIntro && (
                    <div className="absolute bottom-4 left-4 hidden w-52 rounded-2xl border border-white/10 bg-black/55 p-3.5 shadow-2xl backdrop-blur-md sm:block">
                      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/55">
                        Start here
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-white">{freeIntro.title}</span>
                        <Badge variant="success" className="text-[9px]">Free</Badge>
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-white/60">
                        {freeIntro.durationMins} minutes, no pressure.
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{settings.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {settings.timezone.replace("_", " ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[10px] font-medium text-primary">
                    <Star className="size-3 fill-current" /> Verified coach
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Marquee-ish strip */}
        <div className="border-y border-border bg-white/[0.015]">
          <div className="mx-auto grid max-w-6xl grid-cols-2 divide-x divide-border px-8 sm:grid-cols-4">
            {[
              { value: "1:1", label: "Never a group class" },
              { value: "0", label: "Membership lock-ins" },
              { value: freeIntro ? `${freeIntro.durationMins}m` : "60m", label: freeIntro ? "Free intro call" : "Full session" },
              { value: "24/7", label: "Online booking" },
            ].map((item, index) => (
              <div
                key={item.label}
                className={`py-6 ${index < 2 ? "col-span-1" : "col-span-1"} ${index % 2 === 1 ? "pl-5" : ""} sm:pl-6 sm:first:pl-0`}
              >
                <div className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">{item.value}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive sessions + booking */}
        <BookingExperience
          services={activeServices.map((service) => ({
            id: service.id,
            title: service.title,
            description: service.description,
            durationMins: service.durationMins,
            priceCents: service.priceCents,
            currency: service.currency,
            bufferMins: service.bufferMins,
            locationType: service.locationType,
            locationDetails: service.locationDetails ?? "",
          }))}
          trainerName={settings.name}
          timezone={settings.timezone}
          today={todayForTrainer}
          openWeekdays={openWeekdays}
          overrides={overrideMap}
          cancellationWindowHours={settings.cancellationWindowHours}
          minNoticeHours={settings.minNoticeHours}
        />

        {/* Approach */}
        <section id="approach" className="mx-auto max-w-6xl scroll-mt-20 px-8 py-20">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <div>
              <span className="label-mono">The approach</span>
              <h2 className="font-display mt-3 text-[clamp(2rem,4vw,3.2rem)] leading-[1] font-semibold tracking-[-0.04em]">
                Coaching that respects your time.
              </h2>
              <div className="mt-6 space-y-4 text-[14px] leading-relaxed text-muted-foreground">
                {(settings.bio || "Every session is programmed for you — not pulled from a template. We start with where you are, build the basics properly, and layer intensity only when it earns its place.")
                  .split("\n")
                  .filter(Boolean)
                  .map((paragraph) => (
                    <p key={paragraph.slice(0, 24)}>{paragraph}</p>
                  ))}
              </div>
              <div className="mt-8 flex items-center gap-3 rounded-2xl border border-border bg-card/60 p-4">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-semibold text-primary">
                  {initials(settings.name)}
                </div>
                <div>
                  <div className="text-sm font-medium">{settings.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Personal trainer · {location}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  icon: Sparkles,
                  title: "Programmed, not improvised",
                  body: "Each block has a purpose. You will know what we are doing and why before the first rep.",
                },
                {
                  icon: MapPin,
                  title: "Train where it works",
                  body: "In-person sessions at the studio, or virtual check-ins when travel and life get in the way.",
                },
                {
                  icon: Clock3,
                  title: "Booking that stays out of the way",
                  body: `Live availability, instant confirmation, and a manage link to move or cancel without an email chain.`,
                },
                {
                  icon: ShieldCheck,
                  title: "Clear, fair policies",
                  body: `Cancel at least ${settings.cancellationWindowHours} hours ahead for a full refund on paid sessions. The rest is simple.`,
                },
              ].map((item) => (
                <div key={item.title} className="rounded-2xl border border-border bg-card/50 p-5 transition hover:border-primary/25 hover:bg-card">
                  <item.icon className="size-5 text-primary" />
                  <h3 className="font-display mt-4 text-lg font-semibold tracking-tight">{item.title}</h3>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-border bg-white/[0.012]">
          <div className="mx-auto max-w-6xl scroll-mt-20 px-8 py-20">
            <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
              <div>
                <span className="label-mono">Good to know</span>
                <h2 className="font-display mt-3 text-[clamp(2rem,4vw,3rem)] leading-[1] font-semibold tracking-[-0.04em]">
                  Questions, answered.
                </h2>
                <p className="mt-4 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
                  Still unsure? Book the intro call — it is free, and the fastest way to find out if this is a fit.
                </p>
              </div>

              <div className="divide-y divide-border border-y border-border">
                {[
                  {
                    q: "Do I need an account?",
                    a: "No. Booking as a guest takes under a minute. You will get an email with a private manage link to reschedule or cancel later.",
                  },
                  {
                    q: "How do payments work?",
                    a: `Paid sessions use secure Stripe Checkout. Your slot is held for 10 minutes while you pay. Free sessions are confirmed immediately.`,
                  },
                  {
                    q: "What is the cancellation policy?",
                    a: `Cancel or reschedule at least ${settings.cancellationWindowHours} hours before your session for a full refund on paid bookings. Inside that window, the session is non-refundable.`,
                  },
                  {
                    q: "Can I book at short notice?",
                    a: `Online booking closes ${settings.minNoticeHours} hours before a start time. Need something sooner? Reply to your confirmation email and we will see what is possible.`,
                  },
                  {
                    q: "What should I bring?",
                    a: "Water, training shoes and anything you normally use. If it is your first session, arrive five minutes early so we can talk through history and goals.",
                  },
                ].map((item) => (
                  <details key={item.q} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[14px] font-medium">
                      {item.q}
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition group-open:rotate-45 group-open:border-primary/40 group-open:text-primary">
                        +
                      </span>
                    </summary>
                    <p className="mt-2.5 max-w-xl text-[13px] leading-relaxed text-muted-foreground">{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-8 py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
              CS
            </span>
            <span className="text-[12px] text-muted-foreground">
              © {new Date().getFullYear()} {settings.name} · {location}
            </span>
          </div>
          <div className="flex items-center gap-5 text-[11px] text-muted-foreground">
            <a href="#book" className="transition hover:text-foreground">Book</a>
            <Link href="/admin" className="transition hover:text-foreground">Trainer login</Link>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em]">Powered by CoachSlot</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
