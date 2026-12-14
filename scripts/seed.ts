import "./load-env";

import { sql } from "drizzle-orm";

import { db, pool } from "../lib/db";
import {
  availabilityRules,
  availabilityOverrides,
  services,
  trainerSettings,
} from "../lib/db/schema";

/**
 * Idempotent seed: default trainer profile, weekly hours and sample services.
 * Re-run any time — existing rows are left untouched.
 */
async function main() {
  console.log("→ Seeding trainer settings…");

  await db
    .insert(trainerSettings)
    .values({
      id: 1,
      name: "Brad Hamstead",
      headline: "Strength that holds up outside the gym.",
      bio: "I coach people who are done starting over. Ten years of strength & conditioning, a master's in exercise physiology, and a bias for the unglamorous work that actually changes how you move.\n\nBased in North West London, every session is built around your body, your schedule and the life you want to keep living. No bootcamps, no shouting, no recycled programmes.",
      avatarUrl: null,
      timezone: "Europe/London",
      cancellationWindowHours: 24,
      minNoticeHours: 4,
      slotIntervalMins: 15,
    })
    .onConflictDoNothing();

  const existingServices = await db.select({ id: services.id }).from(services).limit(1);

  if (existingServices.length === 0) {
    console.log("→ Seeding services…");
    await db.insert(services).values([
      {
        title: "Discovery Call",
        description:
          "A no-pressure 15 minutes to talk goals, history and whether we're a good fit. Bring questions.",
        durationMins: 15,
        priceCents: 0,
        currency: "gbp",
        bufferMins: 5,
        locationType: "VIRTUAL",
        locationDetails: "Google Meet link sent with your confirmation.",
        isActive: true,
        sortOrder: 1,
      },
      {
        title: "1:1 Strength Session",
        description:
          "Sixty focused minutes of coached strength work. Programming, technique and load management — all yours.",
        durationMins: 60,
        priceCents: 7500,
        currency: "gbp",
        bufferMins: 15,
        locationType: "IN_PERSON",
        locationDetails: "The Studio · 24 Lonsdale Road, London NW6",
        isActive: true,
        sortOrder: 2,
      },
      {
        title: "Virtual Check-In",
        description:
          "Thirty minutes to review your training block, adjust loads and fix the sticking points. Camera on, excuses off.",
        durationMins: 30,
        priceCents: 4000,
        currency: "gbp",
        bufferMins: 10,
        locationType: "VIRTUAL",
        locationDetails: "Google Meet link sent with your confirmation.",
        isActive: true,
        sortOrder: 3,
      },
    ]);
  } else {
    console.log("• Services already exist — skipping.");
  }

  const existingRules = await db.select({ id: availabilityRules.id }).from(availabilityRules).limit(1);

  if (existingRules.length === 0) {
    console.log("→ Seeding weekly availability…");
    // Monday–Friday mornings, Monday–Thursday evenings, Saturday late morning.
    const weekdayMornings = [1, 2, 3, 4, 5];
    await db.insert(availabilityRules).values([
      ...weekdayMornings.map((dayOfWeek) => ({
        dayOfWeek,
        startTime: "06:00",
        endTime: "10:00",
      })),
      ...[1, 2, 3, 4].map((dayOfWeek) => ({
        dayOfWeek,
        startTime: "16:00",
        endTime: "20:00",
      })),
      { dayOfWeek: 6, startTime: "08:00", endTime: "12:00" },
    ]);
  } else {
    console.log("• Availability rules already exist — skipping.");
  }

  // A sample override so the admin dashboard has something to show on day one.
  const today = new Date();
  const sampleDate = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 10));
  const sampleDateIso = sampleDate.toISOString().slice(0, 10);

  await db
    .insert(availabilityOverrides)
    .values({
      date: sampleDateIso,
      isUnavailable: false,
      startTime: "12:00",
      endTime: "15:00",
      note: "Open gym block",
    })
    .onConflictDoNothing();

  const [{ count: ruleCount }] = (
    await db.execute<{ count: number }>(sql`SELECT count(*)::int AS count FROM availability_rules`)
  ).rows;

  console.log(`✓ Seed complete. Weekly windows: ${ruleCount}. Sample override: ${sampleDateIso}`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end().catch(() => {});
  process.exit(1);
});
