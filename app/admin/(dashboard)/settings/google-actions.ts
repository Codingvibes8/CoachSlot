"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { trainerSettings } from "@/lib/db/schema";

export async function disconnectGoogleCalendar() {
  await requireAdmin();
  await db
    .update(trainerSettings)
    .set({
      googleRefreshToken: null,
      googleAccountEmail: null,
      googleConnectedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(trainerSettings.id, 1));

  revalidatePath("/admin/settings");
  revalidatePath("/admin");
  revalidatePath("/");
}
