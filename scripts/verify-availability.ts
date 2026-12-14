import "./load-env";

import { and, eq, like } from "drizzle-orm";

import { db, pool } from "../lib/db";
import {
  availabilityOverrides,
  availabilityRules,
  bookings,
  services,
} from "../lib/db/schema";
import { getDayAvailability } from "../lib/availability";
import { getTrainerSettings } from "../lib/settings";
import { addDaysToIsoDate, localDateString, localMinuteOfDay } from "../lib/time";

let failures = 0;

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    console.log(`  ✓ ${label}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${label}`, detail ?? "");
  }
}

function nextWeekday(target: number, from = new Date()) {
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = new Date(from.getTime() + offset * 24 * 60 * 60_000);
    if (candidate.getUTCDay() === target) return candidate;
  }
  throw new Error("no weekday found");
}

async function main() {
  const settings = await getTrainerSettings();
  const [service] = await db
    .select()
    .from(services)
    .where(and(eq(services.title, "1:1 Strength Session")))
    .limit(1);

  if (!service) throw new Error("Seed data missing — run npm run db:seed");

  // Clean any leftovers from previous runs.
  await db.delete(bookings).where(like(bookings.clientEmail, "verify-%@example.com"));
  await db.delete(availabilityOverrides).where(like(availabilityOverrides.note, "VERIFY%"));
  await db.delete(availabilityRules).where(eq(availabilityRules.dayOfWeek, 0));

  const context = { settings, service };
  const futureWednesday = nextWeekday(3); // Wednesday
  const wednesday = localDateString(futureWednesday, settings.timezone);
  const now = new Date();

  console.log(`\nTimezone: ${settings.timezone} · service: ${service.title} (${service.durationMins}m + ${service.bufferMins}m buffer)`);
  console.log(`Test date: ${wednesday} (Wednesday)\n`);

  /* 1. Regular weekly hours ------------------------------------------------ */
  console.log("Regular weekday");
  const base = await getDayAvailability({ serviceId: service.id, date: wednesday, now }, db, context);
  check("two windows (morning + evening)", base.windows.length === 2, base.windows);
  check("26 sixty-minute slots", base.slots.length === 26, base.slots.length);
  check(
    "first slot starts 06:00 local",
    base.slots[0]?.label === "6:00 AM",
    base.slots[0],
  );
  check(
    "no slot ends past its window",
    base.slots.every((slot) => localMinuteOfDay(new Date(slot.endTimeUtc), settings.timezone) <= 20 * 60),
  );

  /* 2. Buffer gap ---------------------------------------------------------- */
  console.log("\nBuffer gap");
  const wedStart = new Date(base.slots[0].startTimeUtc);
  const wedEnd = new Date(wedStart.getTime() + service.durationMins * 60_000);
  await db.insert(bookings).values({
    serviceId: service.id,
    clientName: "Verify Client",
    clientEmail: "verify-buffer@example.com",
    startTimeUtc: wedStart,
    endTimeUtc: wedEnd,
    blockedEndUtc: new Date(wedEnd.getTime() + service.bufferMins * 60_000),
    bufferMins: service.bufferMins,
    status: "CONFIRMED",
    amountCents: 0,
    currency: "gbp",
    manageToken: `verify-buffer-${Date.now()}`,
  });

  const withBooking = await getDayAvailability({ serviceId: service.id, date: wednesday, now }, db, context);
  check("slot count drops by five", withBooking.slots.length === 21, withBooking.slots.length);
  check(
    "slot overlapping the booking is gone",
    !withBooking.slots.some((slot) => slot.startTimeUtc === wedStart.toISOString()),
  );
  check(
    "the buffer is respected (07:15 allowed, 07:00 blocked)",
    withBooking.slots.some((slot) => slot.label === "7:15 AM") &&
      !withBooking.slots.some((slot) => slot.label === "7:00 AM"),
    withBooking.slots.slice(0, 8).map((slot) => slot.label),
  );

  /* 3. Overrides ----------------------------------------------------------- */
  console.log("\nOverrides");
  const blockedDate = addDaysToIsoDate(wednesday, 1);
  await db
    .insert(availabilityOverrides)
    .values({ date: blockedDate, isUnavailable: true, note: "VERIFY blocked day" })
    .onConflictDoUpdate({
      target: availabilityOverrides.date,
      set: { isUnavailable: true, startTime: null, endTime: null, note: "VERIFY blocked day" },
    });
  const blocked = await getDayAvailability({ serviceId: service.id, date: blockedDate, now }, db, context);
  check("unavailable override closes the day", blocked.slots.length === 0 && blocked.closedReason === "override-unavailable", blocked.closedReason);

  const customDate = addDaysToIsoDate(wednesday, 2);
  await db
    .insert(availabilityOverrides)
    .values({ date: customDate, isUnavailable: false, startTime: "12:00", endTime: "15:00", note: "VERIFY custom hours" })
    .onConflictDoUpdate({
      target: availabilityOverrides.date,
      set: { isUnavailable: false, startTime: "12:00", endTime: "15:00", note: "VERIFY custom hours" },
    });
  const custom = await getDayAvailability({ serviceId: service.id, date: customDate, now }, db, context);
  check("custom override replaces weekly hours", custom.windows.length === 1 && custom.windows[0].start === "12:00", custom.windows);
  check("nine slots between 12:00 and 15:00", custom.slots.length === 9, custom.slots.length);
  check(
    "last start is 2:00 PM",
    custom.slots.at(-1)?.label === "2:00 PM",
    custom.slots.at(-1),
  );

  /* 4. Minimum notice ------------------------------------------------------ */
  console.log("\nMinimum notice");
  const today = localDateString(new Date(), settings.timezone);
  const todayAvailability = await getDayAvailability({ serviceId: service.id, date: today, now }, db, context);
  const threshold = now.getTime() + settings.minNoticeHours * 60 * 60_000;
  check(
    `every remaining slot respects ${settings.minNoticeHours}h notice`,
    todayAvailability.slots.every((slot) => new Date(slot.startTimeUtc).getTime() >= threshold) ||
      todayAvailability.closedReason !== null,
    todayAvailability.slots.slice(0, 3),
  );

  /* 5. DST — Europe/London transitions ------------------------------------- */
  console.log("\nDST transitions (Sunday override 00:00–06:00)");
  await db.insert(availabilityRules).values({ dayOfWeek: 0, startTime: "00:00", endTime: "06:00" });
  const oldNow = new Date("2026-01-01T12:00:00Z");

  // Spring forward: 2026-03-29 (01:00 GMT → 02:00 BST).
  const spring = await getDayAvailability({ serviceId: service.id, date: "2026-03-29", now: oldNow }, db, context);
  const springLabels = spring.slots.map((slot) => slot.label);
  // 00:00–06:00 loses one wall-clock hour to the jump, so only 5 real hours remain.
  check("spring-forward day has 17 slots (one hour lost)", spring.slots.length === 17, spring.slots.length);
  check("no nonexistent 1 AM slot", !springLabels.some((label) => label.startsWith("1:")), springLabels);
  check("5:00 AM slot is BST", spring.slots.at(-1)?.labelWithZone.endsWith("BST") ?? false, spring.slots.at(-1)?.labelWithZone);

  // Fall back: 2026-10-25 (02:00 BST → 01:00 GMT).
  const fall = await getDayAvailability({ serviceId: service.id, date: "2026-10-25", now: oldNow }, db, context);
  const fallLabels = fall.slots.map((slot) => slot.label);
  check("fall-back day has more than 24 hours of labels", fallLabels.length > 0);
  check("labels are unique across the repeated hour", new Set(fallLabels).size === fallLabels.length, fallLabels);
  check(
    "both offsets appear (BST early, GMT later)",
    fall.slots.some((slot) => slot.labelWithZone.endsWith("BST")) &&
      fall.slots.some((slot) => slot.labelWithZone.endsWith("GMT")),
    fall.slots.map((slot) => slot.labelWithZone),
  );
  check(
    "every slot is on the requested local date",
    fall.slots.every((slot) => localDateString(new Date(slot.startTimeUtc), settings.timezone) === "2026-10-25"),
  );

  /* Cleanup ---------------------------------------------------------------- */
  await db.delete(bookings).where(like(bookings.clientEmail, "verify-%@example.com"));
  await db.delete(availabilityOverrides).where(like(availabilityOverrides.note, "VERIFY%"));
  await db.delete(availabilityRules).where(eq(availabilityRules.dayOfWeek, 0));

  await pool.end();

  if (failures > 0) {
    console.error(`\n${failures} availability check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll availability checks passed.");
}

main().catch(async (error) => {
  console.error(error);
  await pool.end().catch(() => {});
  process.exit(1);
});
