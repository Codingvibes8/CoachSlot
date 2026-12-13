"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { bookings, services } from "@/lib/db/schema";
import { and, desc, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";
import { formatTimeLabel, localDateString, startOfLocalDayUtc } from "@/lib/time";
import type { Booking, Service, TrainerSettings } from "@/lib/db/schema";

export type AdminBookingRow = { booking: Booking; service: Service };

export async function listBookings(scope: "upcoming" | "past" | "all" = "upcoming") {
  const now = new Date();
  const where =
    scope === "upcoming"
      ? and(gte(bookings.startTimeUtc, now), inArray(bookings.status, ["PENDING", "CONFIRMED"]))
      : scope === "past"
        ? lt(bookings.startTimeUtc, now)
        : undefined;

  return db
    .select({ booking: bookings, service: services })
    .from(bookings)
    .innerJoin(services, eq(bookings.serviceId, services.id))
    .where(where)
    .orderBy(scope === "past" ? desc(bookings.startTimeUtc) : bookings.startTimeUtc)
    .limit(300);
}

export type DashboardData = {
  todayLabel: string;
  todayBookings: AdminBookingRow[];
  weekSessions: number;
  weekValueCents: number;
  pendingCount: number;
  activeServices: number;
  upcoming: AdminBookingRow[];
  nextSevenDays: { date: string; label: string; count: number }[];
  googleConnected: boolean;
};

export async function getDashboardData(settings: TrainerSettings): Promise<DashboardData> {
  const now = new Date();
  const today = localDateString(now, settings.timezone);
  const dayStart = startOfLocalDayUtc(today, settings.timezone);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60_000);
  const weekEnd = new Date(dayStart.getTime() + 7 * 24 * 60 * 60_000);

  const [todayRows, upcomingRows, counts, serviceCount, weekAgg, weekRows] = await Promise.all([
    db
      .select({ booking: bookings, service: services })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .where(
        and(
          gte(bookings.startTimeUtc, dayStart),
          lt(bookings.startTimeUtc, dayEnd),
          inArray(bookings.status, ["PENDING", "CONFIRMED", "COMPLETED"]),
        ),
      )
      .orderBy(bookings.startTimeUtc),
    db
      .select({ booking: bookings, service: services })
      .from(bookings)
      .innerJoin(services, eq(bookings.serviceId, services.id))
      .where(and(gte(bookings.startTimeUtc, now), inArray(bookings.status, ["PENDING", "CONFIRMED"])))
      .orderBy(bookings.startTimeUtc)
      .limit(8),
    db
      .select({
        pending: sql<number>`count(*) FILTER (WHERE ${bookings.status} = 'PENDING')::int`,
      })
      .from(bookings)
      .where(and(eq(bookings.status, "PENDING"), gt(bookings.startTimeUtc, now))),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(services)
      .where(eq(services.isActive, true)),
    db
      .select({
        sessions: sql<number>`count(*)::int`,
        value: sql<number>`coalesce(sum(${bookings.amountCents}), 0)::int`,
      })
      .from(bookings)
      .where(
        and(
          gte(bookings.startTimeUtc, now),
          lt(bookings.startTimeUtc, weekEnd),
          inArray(bookings.status, ["PENDING", "CONFIRMED"]),
        ),
      ),
    db
      .select({ startTimeUtc: bookings.startTimeUtc })
      .from(bookings)
      .where(
        and(
          gte(bookings.startTimeUtc, dayStart),
          lt(bookings.startTimeUtc, weekEnd),
          inArray(bookings.status, ["PENDING", "CONFIRMED"]),
        ),
      ),
  ]);

  const countsByDate = new Map<string, number>();
  for (const row of weekRows) {
    const key = localDateString(row.startTimeUtc, settings.timezone);
    countsByDate.set(key, (countsByDate.get(key) ?? 0) + 1);
  }

  const nextSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(dayStart.getTime() + index * 24 * 60 * 60_000);
    const dateString = localDateString(date, settings.timezone);
    return {
      date: dateString,
      label: new Intl.DateTimeFormat("en-US", {
        weekday: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(date),
      count: countsByDate.get(dateString) ?? 0,
    };
  });

  return {
    todayLabel: new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: settings.timezone,
    }).format(now),
    todayBookings: todayRows,
    weekSessions: weekAgg[0]?.sessions ?? 0,
    weekValueCents: weekAgg[0]?.value ?? 0,
    pendingCount: counts[0]?.pending ?? 0,
    activeServices: serviceCount[0]?.count ?? 0,
    upcoming: upcomingRows,
    nextSevenDays,
    googleConnected: Boolean(settings.googleRefreshToken),
  };
}

export async function requireAdminForQuery() {
  await requireAdmin();
}
