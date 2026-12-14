import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { trainerSettings, type TrainerSettings } from "@/lib/db/schema";

/** The single trainer row. Seeded by `npm run db:seed`. */
export async function getTrainerSettings(): Promise<TrainerSettings> {
  const [row] = await db.select().from(trainerSettings).limit(1);
  if (row) return row;

  // Self-healing: create the singleton if it is missing so the app never 500s.
  const [created] = await db
    .insert(trainerSettings)
    .values({
      id: 1,
      name: "Brad Hamstead",
      headline: "Personal training that meets you where you are",
      bio: "Set up your trainer profile in the admin dashboard.",
      timezone: "Europe/London",
    })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  const [existing] = await db.select().from(trainerSettings).limit(1);
  if (!existing) throw new Error("trainer_settings row could not be created");
  return existing;
}

/**
 * Serialises booking writes for the single trainer.
 * Takes a Postgres row lock on the singleton settings row inside the caller's tx.
 */
export async function lockTrainerRow(tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) {
  await tx.execute(sql`SELECT id FROM trainer_settings WHERE id = 1 FOR UPDATE`);
}
