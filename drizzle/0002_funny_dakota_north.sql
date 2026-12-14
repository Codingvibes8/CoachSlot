ALTER TABLE "bookings" ALTER COLUMN "currency" SET DEFAULT 'gbp';--> statement-breakpoint
ALTER TABLE "services" ALTER COLUMN "currency" SET DEFAULT 'gbp';--> statement-breakpoint
ALTER TABLE "trainer_settings" ALTER COLUMN "timezone" SET DEFAULT 'Europe/London';