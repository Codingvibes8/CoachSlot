/**
 * Google Calendar integration over the REST API (no heavyweight SDK).
 *
 * Scopes: calendar (read/write) + userinfo.email (so the trainer can see which
 * account is connected).
 */
import { env, googleEnabled } from "@/lib/env";

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/userinfo.email",
];

export { googleEnabled };

export function googleRedirectUri(): string {
  return `${env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/api/admin/google/callback`;
}

export function buildGoogleAuthUrl(state: string): string {
  if (!googleEnabled) throw new Error("Google Calendar is not configured");
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
  token_type: string;
};

async function postForm<T>(url: string, body: Record<string, string>): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
    cache: "no-store",
  });
  const json = (await response.json()) as T & { error?: string; error_description?: string };
  if (!response.ok) {
    throw new Error(
      `Google token request failed (${response.status}): ${json.error_description ?? json.error ?? "unknown error"}`,
    );
  }
  return json;
}

export async function exchangeAuthorizationCode(code: string): Promise<TokenResponse> {
  if (!googleEnabled) throw new Error("Google Calendar is not configured");
  return postForm<TokenResponse>(TOKEN_ENDPOINT, {
    code,
    client_id: env.GOOGLE_CLIENT_ID!,
    client_secret: env.GOOGLE_CLIENT_SECRET!,
    redirect_uri: googleRedirectUri(),
    grant_type: "authorization_code",
  });
}

type CachedToken = { accessToken: string; expiresAt: number };
const tokenCache = new Map<string, CachedToken>();

export async function getAccessToken(refreshToken: string): Promise<string> {
  const cached = tokenCache.get(refreshToken);
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.accessToken;
  }

  if (!googleEnabled) throw new Error("Google Calendar is not configured");

  const data = await postForm<{ access_token: string; expires_in: number }>(TOKEN_ENDPOINT, {
    client_id: env.GOOGLE_CLIENT_ID!,
    client_secret: env.GOOGLE_CLIENT_SECRET!,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  tokenCache.set(refreshToken, {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  });

  return data.access_token;
}

async function googleFetch<T>(
  refreshToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const accessToken = await getAccessToken(refreshToken);
  const response = await fetch(`${CALENDAR_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const json = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    const message = json?.error?.message ?? response.statusText;
    throw new Error(`Google Calendar API error (${response.status}): ${message}`);
  }
  return json as T;
}

export type GoogleBusyInterval = { start: Date; end: Date; source: "google" };

export async function fetchGoogleBusyIntervals(params: {
  refreshToken: string;
  calendarId?: string | null;
  timeMin: Date;
  timeMax: Date;
}): Promise<GoogleBusyInterval[]> {
  const calendarId = params.calendarId || "primary";
  const data = await googleFetch<{
    calendars: Record<string, { busy: { start: string; end: string }[] }>;
  }>(params.refreshToken, "/freeBusy", {
    method: "POST",
    body: JSON.stringify({
      timeMin: params.timeMin.toISOString(),
      timeMax: params.timeMax.toISOString(),
      items: [{ id: calendarId }],
    }),
  });

  const busy = data?.calendars?.[calendarId]?.busy ?? [];
  return busy.map((interval) => ({
    start: new Date(interval.start),
    end: new Date(interval.end),
    source: "google" as const,
  }));
}

export type CalendarEventInput = {
  summary: string;
  description: string;
  location?: string | null;
  startUtc: Date;
  endUtc: Date;
  timezone: string;
  attendeeEmail: string;
  attendeeName: string;
};

function eventBody(input: CalendarEventInput) {
  return JSON.stringify({
    summary: input.summary,
    description: input.description,
    location: input.location ?? undefined,
    start: { dateTime: input.startUtc.toISOString(), timeZone: input.timezone },
    end: { dateTime: input.endUtc.toISOString(), timeZone: input.timezone },
    attendees: [{ email: input.attendeeEmail, displayName: input.attendeeName }],
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email", minutes: 24 * 60 },
        { method: "popup", minutes: 60 },
      ],
    },
    transparency: "opaque",
  });
}

export async function createCalendarEvent(
  refreshToken: string,
  calendarId: string,
  input: CalendarEventInput,
): Promise<string | null> {
  const data = await googleFetch<{ id?: string }>(
    refreshToken,
    `/calendars/${encodeURIComponent(calendarId)}/events?sendUpdates=none`,
    { method: "POST", body: eventBody(input) },
  );
  return data?.id ?? null;
}

export async function updateCalendarEvent(
  refreshToken: string,
  calendarId: string,
  eventId: string,
  input: CalendarEventInput,
): Promise<void> {
  await googleFetch(
    refreshToken,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=none`,
    { method: "PATCH", body: eventBody(input) },
  );
}

export async function deleteCalendarEvent(
  refreshToken: string,
  calendarId: string,
  eventId: string,
): Promise<void> {
  try {
    await googleFetch<void>(
      refreshToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}?sendUpdates=none`,
      { method: "DELETE" },
    );
  } catch (error) {
    // 410 Gone means it was already deleted — treat as success.
    if (error instanceof Error && error.message.includes("(410)")) return;
    throw error;
  }
}

export async function fetchGoogleAccountEmail(refreshToken: string): Promise<string | null> {
  try {
    const accessToken = await getAccessToken(refreshToken);
    const response = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const json = (await response.json()) as { email?: string };
    return json.email ?? null;
  } catch {
    return null;
  }
}
