import { z } from "zod";

import { isIsoDate, isValidTimeZone } from "./time";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const isoDateSchema = z
  .string()
  .trim()
  .refine(isIsoDate, "Use a real date in YYYY-MM-DD format");

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, "Use an IANA timezone such as America/New_York");

const hhmm = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, "Use HH:MM");

/* -------------------------------------------------------------------------- */
/*                                  Guests                                    */
/* -------------------------------------------------------------------------- */

export const createBookingSchema = z.object({
  serviceId: z.string().uuid("Choose a service"),
  startTimeUtc: z.string().datetime({ offset: true, message: "Use an ISO timestamp" }),
  clientName: z.string().trim().min(2, "Please share your name").max(120),
  clientEmail: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  clientPhone: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .max(40)
      .regex(/^[+()\-.\s\d]+$/, "Enter a valid phone number")
      .optional(),
  ),
  intakeNotes: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(2000, "Keep notes under 2000 characters").optional(),
  ),
  clientTimezone: z.preprocess(emptyToUndefined, timezoneSchema.optional()),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid("serviceId must be a UUID"),
  date: isoDateSchema,
  excludeBookingId: z.string().uuid().optional(),
});

export const manageActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({
    action: z.literal("reschedule"),
    startTimeUtc: z.string().datetime({ offset: true, message: "Use an ISO timestamp" }),
  }),
]);

/* -------------------------------------------------------------------------- */
/*                                   Admin                                    */
/* -------------------------------------------------------------------------- */

export const trainerSettingsSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  headline: z.string().trim().max(160).default(""),
  bio: z.string().trim().max(4000).default(""),
  avatarUrl: z.preprocess(emptyToUndefined, z.string().trim().url("Use a full image URL").max(500).optional()),
  timezone: timezoneSchema,
  cancellationWindowHours: z.coerce.number().int().min(0).max(336),
  minNoticeHours: z.coerce.number().int().min(0).max(168),
  slotIntervalMins: z.coerce.number().int().min(5).max(60),
});

export const serviceSchema = z.object({
  title: z.string().trim().min(3, "Give the service a title").max(120),
  description: z.string().trim().max(2000).default(""),
  durationMins: z.coerce
    .number()
    .int()
    .refine((value) => [15, 30, 45, 60, 90].includes(value), "Choose 15, 30, 45, 60 or 90 minutes"),
  priceDollars: z.coerce.number().min(0, "Price cannot be negative").max(100_000),
  currency: z.string().trim().toLowerCase().length(3).default("usd"),
  bufferMins: z.coerce.number().int().min(0).max(120),
  locationType: z.enum(["IN_PERSON", "VIRTUAL", "PHONE"]),
  locationDetails: z.preprocess(emptyToUndefined, z.string().trim().max(300).optional()),
  isActive: z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean()),
});

export const availabilityRuleSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: hhmm,
    endTime: hhmm,
  })
  .refine(
    (value) =>
      Number(value.endTime.slice(0, 2)) * 60 + Number(value.endTime.slice(3, 5)) >
      Number(value.startTime.slice(0, 2)) * 60 + Number(value.startTime.slice(3, 5)),
    { message: "End time must be after start time", path: ["endTime"] },
  );

export const availabilityOverrideSchema = z
  .object({
    date: isoDateSchema,
    isUnavailable: z.preprocess(
      (value) => value === "on" || value === "true" || value === true,
      z.boolean(),
    ),
    startTime: z.preprocess(emptyToUndefined, hhmm.optional()),
    endTime: z.preprocess(emptyToUndefined, hhmm.optional()),
    note: z.preprocess(emptyToUndefined, z.string().trim().max(200).optional()),
  })
  .superRefine((value, ctx) => {
    if (value.isUnavailable) return;
    if (!value.startTime || !value.endTime) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Add both times, or mark the day unavailable", path: ["startTime"] });
      return;
    }
    if (value.endTime <= value.startTime) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "End time must be after start time", path: ["endTime"] });
    }
  });

export const manualBookingSchema = z.object({
  serviceId: z.string().uuid(),
  startTimeUtc: z.string().datetime({ offset: true, message: "Pick a start time" }),
  clientName: z.string().trim().min(2).max(120),
  clientEmail: z.string().trim().toLowerCase().email().max(200),
  clientPhone: z.preprocess(emptyToUndefined, z.string().trim().max(40).optional()),
  intakeNotes: z.preprocess(emptyToUndefined, z.string().trim().max(2000).optional()),
  status: z.enum(["CONFIRMED", "COMPLETED"]).default("CONFIRMED"),
  sendEmail: z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean()),
});

export function flattenFieldErrors(error: z.ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    result[key] = [...(result[key] ?? []), issue.message];
  }
  return result;
}

/** First readable error message, used for toast fallbacks. */
export function firstErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}
