"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { availabilityOverrides, availabilityRules } from "@/lib/db/schema";
import type { ActionState } from "@/lib/action-state";
import { availabilityRuleSchema, availabilityOverrideSchema } from "@/lib/validation";
import { timeStringToMinutes } from "@/lib/time";

function revalidateAvailability() {
  revalidatePath("/admin/availability");
  revalidatePath("/admin");
  revalidatePath("/");
}

export async function addAvailabilityRule(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = availabilityRuleSchema.safeParse({
    dayOfWeek: formData.get("dayOfWeek"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
  });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the times." };
  }

  const { dayOfWeek, startTime, endTime } = parsed.data;
  const start = timeStringToMinutes(startTime);
  const end = timeStringToMinutes(endTime);

  const existing = await db
    .select({ id: availabilityRules.id, startTime: availabilityRules.startTime, endTime: availabilityRules.endTime })
    .from(availabilityRules)
    .where(eq(availabilityRules.dayOfWeek, dayOfWeek));

  const overlaps = existing.some((rule) => {
    const ruleStart = timeStringToMinutes(rule.startTime);
    const ruleEnd = timeStringToMinutes(rule.endTime);
    return start < ruleEnd && end > ruleStart;
  });

  if (overlaps) {
    return { status: "error", message: "That window overlaps one you already have on this day." };
  }

  await db.insert(availabilityRules).values({ dayOfWeek, startTime, endTime });
  revalidateAvailability();
  return { status: "success", message: "Window added." };
}

export async function deleteAvailabilityRule(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.delete(availabilityRules).where(eq(availabilityRules.id, id));
  revalidateAvailability();
}

export async function saveAvailabilityOverride(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const raw = {
    date: formData.get("date"),
    isUnavailable: formData.get("isUnavailable") ?? "false",
    startTime: formData.get("startTime") ?? "",
    endTime: formData.get("endTime") ?? "",
    note: formData.get("note") ?? "",
  };

  const parsed = availabilityOverrideSchema.safeParse(raw);
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the override." };
  }

  const { date, isUnavailable, startTime, endTime, note } = parsed.data;

  await db
    .insert(availabilityOverrides)
    .values({
      date,
      isUnavailable,
      startTime: isUnavailable ? null : (startTime ?? null),
      endTime: isUnavailable ? null : (endTime ?? null),
      note: note ?? null,
    })
    .onConflictDoUpdate({
      target: availabilityOverrides.date,
      set: {
        isUnavailable,
        startTime: isUnavailable ? null : (startTime ?? null),
        endTime: isUnavailable ? null : (endTime ?? null),
        note: note ?? null,
      },
    });

  revalidateAvailability();
  return {
    status: "success",
    message: isUnavailable ? "Day blocked." : "Custom hours saved.",
  };
}

export async function deleteAvailabilityOverride(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await db.delete(availabilityOverrides).where(eq(availabilityOverrides.id, id));
  revalidateAvailability();
}

/** Used when the admin edits hours to avoid silently leaving duplicate/overlapping windows. */
export async function hasOverlappingRule(
  dayOfWeek: number,
  startTime: string,
  endTime: string,
  excludeId?: string,
) {
  const rows = await db
    .select({ id: availabilityRules.id, startTime: availabilityRules.startTime, endTime: availabilityRules.endTime })
    .from(availabilityRules)
    .where(
      excludeId
        ? and(eq(availabilityRules.dayOfWeek, dayOfWeek), ne(availabilityRules.id, excludeId))
        : eq(availabilityRules.dayOfWeek, dayOfWeek),
    );

  const start = timeStringToMinutes(startTime);
  const end = timeStringToMinutes(endTime);
  return rows.some((rule) => {
    const ruleStart = timeStringToMinutes(rule.startTime);
    const ruleEnd = timeStringToMinutes(rule.endTime);
    return start < ruleEnd && end > ruleStart;
  });
}
