import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* -------------------------------------------------------------------------- */
/*                                   Enums                                    */
/* -------------------------------------------------------------------------- */

export const bookingStatusEnum = pgEnum("booking_status", [
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
]);

export const locationTypeEnum = pgEnum("location_type", ["IN_PERSON", "VIRTUAL", "PHONE"]);

export type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];
export type LocationType = (typeof locationTypeEnum.enumValues)[number];

/* -------------------------------------------------------------------------- */
/*                             trainer_settings                               */
/* -------------------------------------------------------------------------- */

/**
 * Singleton table: exactly one row (`id = 1`) describes the trainer.
 */
export const trainerSettings = pgTable("trainer_settings", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull(),
  headline: text("headline").notNull().default(""),
  bio: text("bio").notNull().default(""),
  avatarUrl: text("avatar_url"),
  timezone: text("timezone").notNull().default("America/New_York"),
  cancellationWindowHours: integer("cancellation_window_hours").notNull().default(24),
  minNoticeHours: integer("min_notice_hours").notNull().default(2),
  /** Granularity of generated start times, in minutes. */
  slotIntervalMins: integer("slot_interval_mins").notNull().default(15),
  googleRefreshToken: text("google_refresh_token"),
  googleCalendarId: text("google_calendar_id").default("primary"),
  googleAccountEmail: text("google_account_email"),
  googleConnectedAt: timestamp("google_connected_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("trainer_settings_singleton", sql`${table.id} = 1`),
  check("trainer_settings_min_notice", sql`${table.minNoticeHours} >= 0`),
  check("trainer_settings_cancel_window", sql`${table.cancellationWindowHours} >= 0`),
  check("trainer_settings_slot_interval", sql`${table.slotIntervalMins} BETWEEN 5 AND 60`),
]);

/* -------------------------------------------------------------------------- */
/*                                  services                                  */
/* -------------------------------------------------------------------------- */

export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    durationMins: integer("duration_mins").notNull(),
    priceCents: integer("price_cents").notNull().default(0),
    currency: text("currency").notNull().default("usd"),
    bufferMins: integer("buffer_mins").notNull().default(10),
    locationType: locationTypeEnum("location_type").notNull().default("IN_PERSON"),
    locationDetails: text("location_details"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("services_active_idx").on(table.isActive, table.sortOrder),
    check("services_duration_positive", sql`${table.durationMins} > 0`),
    check("services_price_non_negative", sql`${table.priceCents} >= 0`),
    check("services_buffer_range", sql`${table.bufferMins} BETWEEN 0 AND 180`),
  ],
);

/* -------------------------------------------------------------------------- */
/*                            availability_rules                              */
/* -------------------------------------------------------------------------- */

/** Weekly recurring windows, expressed in the trainer's local timezone. */
export const availabilityRules = pgTable(
  "availability_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** 0 = Sunday … 6 = Saturday */
    dayOfWeek: integer("day_of_week").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("availability_rules_dow_idx").on(table.dayOfWeek),
    check("availability_rules_dow_range", sql`${table.dayOfWeek} BETWEEN 0 AND 6`),
    check("availability_rules_time_order", sql`${table.startTime} < ${table.endTime}`),
  ],
);

/** Single-date overrides. A row with start/end replaces that day's rules. */
export const availabilityOverrides = pgTable(
  "availability_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date", { mode: "string" }).notNull(),
    isUnavailable: boolean("is_unavailable").notNull().default(false),
    startTime: time("start_time"),
    endTime: time("end_time"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("availability_overrides_date_key").on(table.date),
    check(
      "availability_overrides_time_pair",
      sql`(${table.startTime} IS NULL AND ${table.endTime} IS NULL)
          OR (${table.startTime} IS NOT NULL AND ${table.endTime} IS NOT NULL AND ${table.startTime} < ${table.endTime})`,
    ),
  ],
);

/* -------------------------------------------------------------------------- */
/*                                  bookings                                  */
/* -------------------------------------------------------------------------- */

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "restrict" }),
    clientName: text("client_name").notNull(),
    clientEmail: text("client_email").notNull(),
    clientPhone: text("client_phone"),
    intakeNotes: text("intake_notes"),
    /** Snapshot of the client's timezone, used for display in emails. */
    clientTimezone: text("client_timezone"),

    /** All instants are stored in UTC. */
    startTimeUtc: timestamp("start_time_utc", { withTimezone: true }).notNull(),
    endTimeUtc: timestamp("end_time_utc", { withTimezone: true }).notNull(),
    /**
     * `end_time_utc + buffer`. Maintained by the application and used by the
     * GiST exclusion constraint that makes double-booking impossible.
     */
    blockedEndUtc: timestamp("blocked_end_utc", { withTimezone: true }).notNull(),
    bufferMins: integer("buffer_mins").notNull().default(0),

    status: bookingStatusEnum("status").notNull().default("PENDING"),
    amountCents: integer("amount_cents").notNull().default(0),
    currency: text("currency").notNull().default("usd"),

    stripeSessionId: text("stripe_session_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    refundId: text("refund_id"),

    manageToken: text("manage_token").notNull(),
    /** Paid bookings hold their slot for 10 minutes while checkout completes. */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),

    googleEventId: text("google_event_id"),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    confirmationSentAt: timestamp("confirmation_sent_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    /** client | admin | hold-expired | refund-failed */
    cancellationReason: text("cancellation_reason"),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("bookings_manage_token_key").on(table.manageToken),
    uniqueIndex("bookings_stripe_session_key").on(table.stripeSessionId),
    index("bookings_start_idx").on(table.startTimeUtc),
    index("bookings_status_start_idx").on(table.status, table.startTimeUtc),
    index("bookings_email_idx").on(table.clientEmail),
    check("bookings_time_order", sql`${table.endTimeUtc} > ${table.startTimeUtc}`),
    check("bookings_blocked_end", sql`${table.blockedEndUtc} >= ${table.endTimeUtc}`),
    check("bookings_amount_non_negative", sql`${table.amountCents} >= 0`),
  ],
);

export const bookingsRelations = relations(bookings, ({ one }) => ({
  service: one(services, {
    fields: [bookings.serviceId],
    references: [services.id],
  }),
}));

export const servicesRelations = relations(services, ({ many }) => ({
  bookings: many(bookings),
}));

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

export type TrainerSettings = typeof trainerSettings.$inferSelect;
export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;
export type AvailabilityRule = typeof availabilityRules.$inferSelect;
export type AvailabilityOverride = typeof availabilityOverrides.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;

/** Used by raw SQL helpers when checking for slot conflicts. */
export const sqlNow = sql`now()`;
