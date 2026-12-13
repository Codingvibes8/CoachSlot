import "server-only";

import { auth } from "@/auth";

/** Guard for server components, server actions and route handlers. */
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export async function isAdmin() {
  const session = await auth();
  return Boolean(session?.user);
}
