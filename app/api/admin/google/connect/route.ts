import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { requireAdmin } from "@/lib/auth-guard";
import { buildGoogleAuthUrl, googleEnabled } from "@/lib/google-calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATE_COOKIE = "coachslot_google_state";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;

  try {
    await requireAdmin();
  } catch {
    return NextResponse.redirect(new URL("/admin/login?callbackUrl=%2Fadmin%2Fsettings", origin));
  }

  if (!googleEnabled) {
    return NextResponse.redirect(new URL("/admin/settings?google=unconfigured", origin));
  }

  const state = randomBytes(24).toString("base64url");
  const cookieStore = await cookies();
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });

  return NextResponse.redirect(buildGoogleAuthUrl(state));
}
