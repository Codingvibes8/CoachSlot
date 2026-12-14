import { z } from "zod";

/**
 * Centralised, validated runtime configuration.
 * Fails fast with a readable error instead of `undefined` surprises at runtime.
 */
const optionalString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().optional(),
);
const optionalEmail = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().email().optional(),
);

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 chars"),
  ADMIN_EMAIL: z.string().email(),
  ADMIN_PASSWORD_HASH: z.string().min(20, "ADMIN_PASSWORD_HASH must be a bcrypt hash"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  STRIPE_SECRET_KEY: optionalString,
  STRIPE_WEBHOOK_SECRET: optionalString,
  RESEND_API_KEY: optionalString,
  EMAIL_FROM: z.string().default("CoachSlot <bookings@coachslot.app>"),
  CRON_SECRET: optionalString,
  CRON_INTERVAL_HOURS: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.coerce.number().int().min(1).max(24).default(24),
  ),
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  TRAINER_NOTIFICATION_EMAIL: optionalEmail,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  • ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${issues}`);
}

export const env = parsed.data;

/**
 * bcrypt hashes contain `$`, which dotenv-expand in .env files would eat.
 * Accept either a raw hash (host env vars) or a `base64:`-prefixed one.
 */
export const adminPasswordHash = env.ADMIN_PASSWORD_HASH.startsWith("base64:")
  ? Buffer.from(env.ADMIN_PASSWORD_HASH.slice(7), "base64").toString("utf8")
  : env.ADMIN_PASSWORD_HASH;

export const stripeEnabled = Boolean(env.STRIPE_SECRET_KEY);
export const emailEnabled = Boolean(env.RESEND_API_KEY);
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
