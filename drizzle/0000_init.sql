CREATE TYPE "public"."booking_status" AS ENUM('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED');--> statement-breakpoint
CREATE TYPE "public"."location_type" AS ENUM('IN_PERSON', 'VIRTUAL', 'PHONE');--> statement-breakpoint
CREATE TABLE "availability_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"is_unavailable" boolean DEFAULT false NOT NULL,
	"start_time" time,
	"end_time" time,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "availability_overrides_time_pair" CHECK (("availability_overrides"."start_time" IS NULL AND "availability_overrides"."end_time" IS NULL)
          OR ("availability_overrides"."start_time" IS NOT NULL AND "availability_overrides"."end_time" IS NOT NULL AND "availability_overrides"."start_time" < "availability_overrides"."end_time"))
);
--> statement-breakpoint
CREATE TABLE "availability_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day_of_week" integer NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "availability_rules_dow_range" CHECK ("availability_rules"."day_of_week" BETWEEN 0 AND 6),
	CONSTRAINT "availability_rules_time_order" CHECK ("availability_rules"."start_time" < "availability_rules"."end_time")
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service_id" uuid NOT NULL,
	"client_name" text NOT NULL,
	"client_email" text NOT NULL,
	"client_phone" text,
	"intake_notes" text,
	"client_timezone" text,
	"start_time_utc" timestamp with time zone NOT NULL,
	"end_time_utc" timestamp with time zone NOT NULL,
	"blocked_end_utc" timestamp with time zone NOT NULL,
	"buffer_mins" integer DEFAULT 0 NOT NULL,
	"status" "booking_status" DEFAULT 'PENDING' NOT NULL,
	"amount_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'usd' NOT NULL,
	"stripe_session_id" text,
	"stripe_payment_intent_id" text,
	"refund_id" text,
	"manage_token" text NOT NULL,
	"hold_expires_at" timestamp with time zone,
	"google_event_id" text,
	"reminder_sent_at" timestamp with time zone,
	"confirmation_sent_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_time_order" CHECK ("bookings"."end_time_utc" > "bookings"."start_time_utc"),
	CONSTRAINT "bookings_blocked_end" CHECK ("bookings"."blocked_end_utc" >= "bookings"."end_time_utc"),
	CONSTRAINT "bookings_amount_non_negative" CHECK ("bookings"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"duration_mins" integer NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'usd' NOT NULL,
	"buffer_mins" integer DEFAULT 10 NOT NULL,
	"location_type" "location_type" DEFAULT 'IN_PERSON' NOT NULL,
	"location_details" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_duration_positive" CHECK ("services"."duration_mins" > 0),
	CONSTRAINT "services_price_non_negative" CHECK ("services"."price_cents" >= 0),
	CONSTRAINT "services_buffer_range" CHECK ("services"."buffer_mins" BETWEEN 0 AND 180)
);
--> statement-breakpoint
CREATE TABLE "trainer_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"name" text NOT NULL,
	"headline" text DEFAULT '' NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"avatar_url" text,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"cancellation_window_hours" integer DEFAULT 24 NOT NULL,
	"min_notice_hours" integer DEFAULT 2 NOT NULL,
	"slot_interval_mins" integer DEFAULT 15 NOT NULL,
	"google_refresh_token" text,
	"google_calendar_id" text DEFAULT 'primary',
	"google_account_email" text,
	"google_connected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trainer_settings_singleton" CHECK ("trainer_settings"."id" = 1),
	CONSTRAINT "trainer_settings_min_notice" CHECK ("trainer_settings"."min_notice_hours" >= 0),
	CONSTRAINT "trainer_settings_cancel_window" CHECK ("trainer_settings"."cancellation_window_hours" >= 0),
	CONSTRAINT "trainer_settings_slot_interval" CHECK ("trainer_settings"."slot_interval_mins" BETWEEN 5 AND 60)
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "availability_overrides_date_key" ON "availability_overrides" USING btree ("date");--> statement-breakpoint
CREATE INDEX "availability_rules_dow_idx" ON "availability_rules" USING btree ("day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_manage_token_key" ON "bookings" USING btree ("manage_token");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_stripe_session_key" ON "bookings" USING btree ("stripe_session_id");--> statement-breakpoint
CREATE INDEX "bookings_start_idx" ON "bookings" USING btree ("start_time_utc");--> statement-breakpoint
CREATE INDEX "bookings_status_start_idx" ON "bookings" USING btree ("status","start_time_utc");--> statement-breakpoint
CREATE INDEX "bookings_email_idx" ON "bookings" USING btree ("client_email");--> statement-breakpoint
CREATE INDEX "services_active_idx" ON "services" USING btree ("is_active","sort_order");