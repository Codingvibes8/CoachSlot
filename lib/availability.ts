import { and, asc, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  availabilityOverrides,
  availabilityRules,
  bookings,
  services,
  type AvailabilityOverride,
  type AvailabilityRule,
  type Service,
  type TrainerSettings,
} from "@/lib/db/schema";
import { getTrainerSettings } from "@/lib/settings";
import {
  addDaysToIsoDate,
  formatTimeLabel,
  formatTimeLabelWithZone,
  getLocalParts,
  localDateString,
  startOfLocalDayUtc,
  timeStringToMinutes,
} from "@/lib/time";

export type DbClient = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type BusyInterval = {
  start: Date;
  end: Date;
  source: "booking" | "google";
};

export type TimeWindow = { start: string; end: string; startMinutes: number; endMinutes: number };

export type AvailableSlot = {
  /** ISO string, UTC */
  startTimeUtc: string;
  /** ISO string, UTC (session end — excludes buffer) */
  endTimeUtc: string;
  /** Trainer-local label, e.g. "9:00 AM" */
  label: string;
  /** Trainer-local label with abbreviation, e.g. "9:00 AM EST" */
  labelWithZone: string;
};

export type ClosedReason = "no-hours" | "override-unavailable" | "past" | null;

export type DayAvailability = {
  date: string;
  timezone: string;
  serviceId: string;
  serviceTitle: string;
  durationMins: number;
  bufferMins: number;
  slotIntervalMins: number;
  minNoticeHours: number;
  windows: TimeWindow[];
  slots: AvailableSlot[];
  closedReason: ClosedReason;
};

export type AvailabilityOptions = {
  serviceId: string;
  date: string;
  now?: Date;
  /** Extra busy intervals (e.g. Google Calendar) to subtract. */
  busy?: BusyInterval[];
  /** Skip the min-notice filter (used by the admin when booking on a client's behalf). */
  ignoreMinNotice?: boolean;
  /** Ignore a booking's own hold — used when rescheduling it. */
  excludeBookingId?: string;
};

/* -------------------------------------------------------------------------- */
/*                              Query helpers                                 */
/* -------------------------------------------------------------------------- */

export async function getServiceById(
  serviceId: string,
  client: DbClient = db,
  { activeOnly = false }: { activeOnly?: boolean } = {},
): Promise<Service | null> {
  const conditions = [eq(services.id, serviceId)];
  if (activeOnly) conditions.push(eq(services.isActive, true));

  const [service] = await client
    .select()
    .from(services)
    .where(and(...conditions))
    .limit(1);

  return service ?? null;
}

async function loadWindows(
  client: DbClient,
  date: string,
): Promise<{ windows: TimeWindow[]; override: AvailabilityOverride | undefined; reason: ClosedReason }> {
  const [override] = await client
    .select()
    .from(availabilityOverrides)
    .where(eq(availabilityOverrides.date, date))
    .limit(1);

  if (override?.isUnavailable) {
    return { windows: [], override, reason: "override-unavailable" };
  }

  let rows: AvailabilityRule[] = [];
  if (override?.startTime && override?.endTime) {
    rows = [
      {
        id: override.id,
        dayOfWeek: 0,
        startTime: override.startTime,
        endTime: override.endTime,
        createdAt: override.createdAt,
      },
    ];
  } else {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    rows = await client
      .select()
      .from(availabilityRules)
      .where(eq(availabilityRules.dayOfWeek, weekday))
      .orderBy(asc(availabilityRules.startTime));
  }

  const windows = rows
    .map((rule) => {
      const startMinutes = timeStringToMinutes(rule.startTime);
      const endMinutes = timeStringToMinutes(rule.endTime);
      return {
        start: rule.startTime.slice(0, 5),
        end: rule.endTime.slice(0, 5),
        startMinutes,
        endMinutes,
      };
    })
    .filter((w) => Number.isFinite(w.startMinutes) && Number.isFinite(w.endMinutes) && w.endMinutes > w.startMinutes)
    .sort((a, b) => a.startMinutes - b.startMinutes);

  // Sanity: dates in the trainer's timezone, not the server's.
  return { windows, override, reason: null };
}

/**
 * Bookings that still own their slot: CONFIRMED, or PENDING with an unexpired
 * hold. Anything else has released the time.
 */
async function loadBookingBusy(
  client: DbClient,
  dayStart: Date,
  dayEnd: Date,
  now: Date,
  excludeBookingId?: string,
): Promise<BusyInterval[]> {
  const searchStart = new Date(dayStart.getTime() - 24 * 60 * 60_000);
  const searchEnd = new Date(dayEnd.getTime() + 24 * 60 * 60_000);

  const rows = await client
    .select({
      startTimeUtc: bookings.startTimeUtc,
      blockedEndUtc: bookings.blockedEndUtc,
    })
    .from(bookings)
    .where(
      and(
        inArray(bookings.status, ["PENDING", "CONFIRMED"]),
        lt(bookings.startTimeUtc, searchEnd),
        gt(bookings.blockedEndUtc, searchStart),
        or(
          eq(bookings.status, "CONFIRMED"),
          isNull(bookings.holdExpiresAt),
          gt(bookings.holdExpiresAt, now),
        ),
        excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
      ),
    );

  return rows.map((row) => ({
    start: row.startTimeUtc,
    end: row.blockedEndUtc,
    source: "booking" as const,
  }));
}

export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number) {
  return aStart < bEnd && aEnd > bStart;
}

/* -------------------------------------------------------------------------- */
/*                                Slot engine                                 */
/* -------------------------------------------------------------------------- */

export async function getDayAvailability(
  options: AvailabilityOptions,
  client: DbClient = db,
  context?: { settings?: TrainerSettings; service?: Service },
): Promise<DayAvailability> {
  const now = options.now ?? new Date();
  const settings = context?.settings ?? (await getTrainerSettings());
  const service = context?.service ?? (await getServiceById(options.serviceId, client, { activeOnly: true }));

  if (!service) {
    throw new ServiceNotFoundError();
  }

  const timezone = settings.timezone;
  const dayStart = startOfLocalDayUtc(options.date, timezone);
  const dayEnd = startOfLocalDayUtc(addDaysToIsoDate(options.date, 1), timezone);

  const { windows, reason } = await loadWindows(client, options.date);

  const base: DayAvailability = {
    date: options.date,
    timezone,
    serviceId: service.id,
    serviceTitle: service.title,
    durationMins: service.durationMins,
    bufferMins: service.bufferMins,
    slotIntervalMins: settings.slotIntervalMins,
    minNoticeHours: settings.minNoticeHours,
    windows,
    slots: [],
    closedReason: reason,
  };

  if (windows.length === 0) {
    return base;
  }

  if (dayEnd.getTime() <= now.getTime()) {
    return { ...base, closedReason: "past" };
  }

  const bookingBusy = await loadBookingBusy(client, dayStart, dayEnd, now, options.excludeBookingId);
  const busy = [...bookingBusy, ...(options.busy ?? [])];

  const durationMs = service.durationMins * 60_000;
  const bufferMs = service.bufferMins * 60_000;
  const stepMs = Math.max(5, settings.slotIntervalMins) * 60_000;
  const earliestStart =
    options.ignoreMinNotice || settings.minNoticeHours <= 0
      ? now.getTime()
      : now.getTime() + settings.minNoticeHours * 60 * 60_000;

  const slots: AvailableSlot[] = [];
  const seenLabels = new Set<string>();

  for (let cursor = dayStart.getTime(); cursor < dayEnd.getTime(); cursor += stepMs) {
    const start = new Date(cursor);
    if (start.getTime() < earliestStart) continue;

    const end = new Date(start.getTime() + durationMs);
    if (end.getTime() > dayEnd.getTime()) continue;

    const startParts = getLocalParts(start, timezone);
    const startMinutes = startParts.hour * 60 + startParts.minute;
    const endDate = localDateString(end, timezone);
    if (endDate !== options.date) continue;
    const endParts = getLocalParts(end, timezone);
    const endMinutes = endParts.hour * 60 + endParts.minute;

    const window = windows.find(
      (w) => startMinutes >= w.startMinutes && endMinutes <= w.endMinutes && endMinutes > startMinutes,
    );
    if (!window) continue;

    const label = formatTimeLabel(start, timezone);
    // On a fall-back day the same wall-clock label occurs twice. Offer it once.
    if (seenLabels.has(label)) continue;

    const candidateStart = start.getTime();
    const candidateEnd = end.getTime() + bufferMs;
    const conflict = busy.some((interval) =>
      intervalsOverlap(candidateStart, candidateEnd, interval.start.getTime(), interval.end.getTime()),
    );
    if (conflict) continue;

    seenLabels.add(label);
    slots.push({
      startTimeUtc: start.toISOString(),
      endTimeUtc: end.toISOString(),
      label,
      labelWithZone: formatTimeLabelWithZone(start, timezone),
    });
  }

  return { ...base, slots };
}

export class ServiceNotFoundError extends Error {
  constructor() {
    super("Service not found or inactive");
    this.name = "ServiceNotFoundError";
  }
}

/**
 * Validates that a requested start time is still bookable. Returns the slot
 * (with the server's canonical end time) or throws.
 */
export async function assertSlotAvailable(
  params: {
    serviceId: string;
    startTimeUtc: Date | string;
    ignoreMinNotice?: boolean;
    now?: Date;
    excludeBookingId?: string;
  },
  client: DbClient = db,
  context?: { settings?: TrainerSettings; service?: Service },
): Promise<AvailableSlot> {
  const start = typeof params.startTimeUtc === "string" ? new Date(params.startTimeUtc) : params.startTimeUtc;
  if (Number.isNaN(start.getTime())) throw new SlotUnavailableError("Invalid start time");

  const settings = context?.settings ?? (await getTrainerSettings());
  const date = localDateString(start, settings.timezone);

  const availability = await getDayAvailability(
    {
      serviceId: params.serviceId,
      date,
      now: params.now,
      ignoreMinNotice: params.ignoreMinNotice,
      excludeBookingId: params.excludeBookingId,
    },
    client,
    context,
  );

  const match = availability.slots.find(
    (slot) => new Date(slot.startTimeUtc).getTime() === start.getTime(),
  );

  if (!match) throw new SlotUnavailableError("That time is no longer available");
  return match;
}

export class SlotUnavailableError extends Error {
  constructor(message = "That time is no longer available") {
    super(message);
    this.name = "SlotUnavailableError";
  }
}
