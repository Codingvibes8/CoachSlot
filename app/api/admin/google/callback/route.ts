import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { trainerSettings } from "@/lib/db/schema";
import {
  exchangeAuthorizationCode,
  fetchGoogleAccountEmail,
  googleEnabled,
} from "@/lib/google-calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "coachslot_google_state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const settingsUrl = new URL("/admin/settings", url.origin);

  try {
    await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL("/admin/login?callbackUrl=%2Fadmin%2Fsettings", url.origin));
  }

  if (!googleEnabled) {
    return NextResponse.redirect(new URL("/admin/settings?google=unconfigured", url.origin));
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(STATE_COOKIE)?.value;
  cookieStore.delete(STATE_COOKIE);

  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    console.warn("[google] authorization denied:", oauthError);
    settingsUrl.searchParams.set("google", "denied");
    return NextResponse.redirect(settingsUrl);
  }

  if (!code || !state || !expectedState || state !== expectedState) {
    console.warn("[google] OAuth state mismatch");
    settingsUrl.searchParams.set("google", "error");
    return NextResponse.redirect(settingsUrl);
  }

  try {
    const tokens = await exchangeAuthorizationCode(code);
    if (!tokens.refresh_token) {
      throw new Error("Google did not return a refresh token. Remove the app's access and retry.");
    }

    const email = await fetchGoogleAccountEmail(tokens.refresh_token);

    await db
      .update(trainerSettings)
      .set({
        googleRefreshToken: tokens.refresh_token,
        googleCalendarId: "primary",
        googleAccountEmail: email,
        googleConnectedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(trainerSettings.id, 1));

    settingsUrl.searchParams.set("google", "connected");
    return NextResponse.redirect(settingsUrl);
  } catch (error) {
    console.error("[google] token exchange failed", error);
    settingsUrl.searchParams.set("google", "error");
    return NextResponse.redirect(settingsUrl);
  }
}
