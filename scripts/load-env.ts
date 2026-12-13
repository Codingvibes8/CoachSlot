import { config } from "dotenv";
import path from "node:path";

// Scripts run outside Next.js, so load env manually (.env.local wins).
config({ path: path.resolve(process.cwd(), ".env.local"), quiet: true });
config({ path: path.resolve(process.cwd(), ".env"), quiet: true });
