import type { NextAuthConfig } from "next-auth";

/**
 * Edge-safe slice of the Auth.js config. Imported by middleware, so it must not
 * pull in Node-only dependencies (bcrypt, pg, …).
 */
export const authConfig = {
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/admin/login" },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.role = "admin";
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "admin";
        session.user.name = "Trainer";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
