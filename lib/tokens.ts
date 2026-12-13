import { randomBytes } from "node:crypto";

/** How long a paid booking holds its slot while checkout is open. */
export const HOLD_MINUTES = 10;

/** Cryptographically random, URL-safe token for /manage/[token]. */
export function generateManageToken(): string {
  return randomBytes(24).toString("base64url");
}

export function holdExpiryFrom(now: Date): Date {
  return new Date(now.getTime() + HOLD_MINUTES * 60_000);
}
