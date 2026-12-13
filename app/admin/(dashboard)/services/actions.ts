"use server";

import { and, eq, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { bookings, services } from "@/lib/db/schema";
import type { ActionState } from "@/lib/action-state";
import { firstErrorMessage, flattenFieldErrors, serviceSchema } from "@/lib/validation";

function parseServiceForm(formData: FormData) {
  return serviceSchema.safeParse({
    title: formData.get("title"),
    description: formData.get("description") ?? "",
    durationMins: formData.get("durationMins"),
    priceDollars: formData.get("priceDollars"),
    currency: formData.get("currency") || "usd",
    bufferMins: formData.get("bufferMins"),
    locationType: formData.get("locationType"),
    locationDetails: formData.get("locationDetails") ?? "",
    isActive: formData.get("isActive") ?? "true",
  });
}

export async function saveService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();

  const parsed = parseServiceForm(formData);
  if (!parsed.success) {
    return {
      status: "error",
      message: firstErrorMessage(parsed.error),
      fieldErrors: flattenFieldErrors(parsed.error),
    };
  }

  const values = parsed.data;
  const id = String(formData.get("id") ?? "").trim();
  const record = {
    title: values.title,
    description: values.description,
    durationMins: values.durationMins,
    priceCents: Math.round(values.priceDollars * 100),
    currency: values.currency,
    bufferMins: values.bufferMins,
    locationType: values.locationType,
    locationDetails: values.locationDetails ?? null,
    isActive: values.isActive,
    updatedAt: new Date(),
  };

  try {
    if (id) {
      const parsedId = z.string().uuid().safeParse(id);
      if (!parsedId.success) return { status: "error", message: "Unknown service." };
      await db.update(services).set(record).where(eq(services.id, id));
    } else {
      const [row] = await db
        .select({ maxOrder: max(services.sortOrder) })
        .from(services);
      await db.insert(services).values({ ...record, sortOrder: (row?.maxOrder ?? 0) + 1 });
    }
  } catch (error) {
    console.error("saveService failed", error);
    return { status: "error", message: "Could not save the service. Please try again." };
  }

  revalidatePath("/admin/services");
  revalidatePath("/");
  return { status: "success", message: id ? "Service updated." : "Service created." };
}

export async function setServiceActive(id: string, isActive: boolean): Promise<ActionState> {
  await requireAdmin();
  const parsedId = z.string().uuid().safeParse(id);
  if (!parsedId.success) return { status: "error", message: "Unknown service." };

  await db.update(services).set({ isActive, updatedAt: new Date() }).where(eq(services.id, id));
  revalidatePath("/admin/services");
  revalidatePath("/");
  return { status: "success", message: isActive ? "Service is live." : "Service hidden from booking." };
}

export async function deleteService(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const parsedId = z.string().uuid().safeParse(id);
  if (!parsedId.success) return { status: "error", message: "Unknown service." };

  const [used] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(bookings)
    .where(eq(bookings.serviceId, id));

  if ((used?.count ?? 0) > 0) {
    return {
      status: "error",
      message: "This service has bookings attached. Turn it off instead of deleting it.",
    };
  }

  await db.delete(services).where(and(eq(services.id, id)));
  revalidatePath("/admin/services");
  revalidatePath("/");
  return { status: "success", message: "Service deleted." };
}
