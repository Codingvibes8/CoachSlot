import "./load-env";
import { eq } from "drizzle-orm";
import { db, pool } from "../lib/db";
import { availabilityRules } from "../lib/db/schema";

async function main() {
  const action = process.argv[2];
  if (action === "add") {
    await db.insert(availabilityRules).values({ dayOfWeek: 0, startTime: "00:00", endTime: "06:00" });
    console.log("added");
  } else {
    await db.delete(availabilityRules).where(eq(availabilityRules.dayOfWeek, 0));
    console.log("removed");
  }
  await pool.end();
}

main();
