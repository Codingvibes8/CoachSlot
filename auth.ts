import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";

import { authConfig } from "@/auth.config";
import { adminPasswordHash, env } from "@/lib/env";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Admin",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const emailMatches =
          parsed.data.email.trim().toLowerCase() === env.ADMIN_EMAIL.trim().toLowerCase();
        // Always hash-compare so response time does not reveal which step failed.
        const passwordMatches = await bcrypt.compare(parsed.data.password, adminPasswordHash);

        if (!emailMatches || !passwordMatches) return null;

        return { id: "admin", email: env.ADMIN_EMAIL, name: "Trainer", role: "admin" };
      },
    }),
  ],
});
