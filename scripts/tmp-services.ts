import "./load-env";
import { db, pool } from "../lib/db";
import { services } from "../lib/db/schema";

async function main() {
  const rows = await db.select({ id: services.id, title: services.title }).from(services);
  console.log(JSON.stringify(rows));
  await pool.end();
}

main();
