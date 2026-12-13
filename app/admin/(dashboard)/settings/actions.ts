"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { trainerSettings } from "@/lib/db/schema";
import type { ActionState } from "@/lib/action-state";
import { firstErrorMessage, flattenFieldErrors, trainerSettingsSchema } from "@/lib/validation";

export async function saveTrainerSettings(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();

  const parsed = trainerSettingsSchema.safeParse({
    name: formData.get("name"),
    headline: formData.get("headline") ?? "",
    bio: formData.get("bio") ?? "",
    avatarUrl: formData.get("avatarUrl") ?? "",
    timezone: formData.get("timezone"),
    cancellationWindowHours: formData.get("cancellationWindowHours"),
    minNoticeHours: formData.get("minNoticeHours"),
    slotIntervalMins: formData.get("slotIntervalMins"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: firstErrorMessage(parsed.error),
      fieldErrors: flattenFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;

  try {
    await db
      .update(trainerSettings)
      .set({
        name: values.name,
        headline: values.headline,
        bio: values.bio,
        avatarUrl: values.avatarUrl ?? null,
        timezone: values.timezone,
        cancellationWindowHours: values.cancellationWindowHours,
        minNoticeHours: values.minNoticeHours,
        slotIntervalMins: values.slotIntervalMins,
        updatedAt: new Date(),
      })
      .where(eq(trainerSettings.id, 1));
  } catch (error) {
    console.error("saveTrainerSettings failed", error);
    return { status: "error", message: "Could not save settings. Please try again." };
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  revalidatePath("/");
  return { status: "success", message: "Settings saved." };
}
