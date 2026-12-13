import "./load-env";

import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { db, pool } from "../lib/db";

/**
 * Applies Drizzle migrations, then the constraints that Drizzle Kit cannot
 * express: the GiST exclusion constraint that makes overlapping bookings
 * physically impossible at the database level.
 */
async function main() {
  console.log("→ Applying Drizzle migrations…");
  await migrate(db, { migrationsFolder: "drizzle" });

  console.log("→ Ensuring overlap-prevention constraint…");
  await db.execute(sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_overlap'
      ) THEN
        ALTER TABLE bookings
          ADD CONSTRAINT bookings_no_overlap
          EXCLUDE USING gist (
            tstzrange(start_time_utc, blocked_end_utc, '[)') WITH &&
          )
          WHERE (status IN ('PENDING', 'CONFIRMED'));
      END IF;
    END
    $$;
  `);

  const [{ constraint }] = (
    await db.execute<{ constraint: string }>(
      sql`SELECT conname AS constraint FROM pg_constraint WHERE conname = 'bookings_no_overlap'`,
    )
  ).rows;

  console.log(`✓ Migrations applied. Overlap constraint: ${constraint ?? "MISSING"}`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end().catch(() => {});
  process.exit(1);
});
