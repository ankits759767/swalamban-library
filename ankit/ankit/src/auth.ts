/**
 * NextAuth v5: Google OAuth with database sessions.
 * Email/password sign-in lives in `/api/auth` (NextAuth's Credentials provider
 * cannot use database sessions) and writes to the same `sessions` table.
 */
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { crystalAdapter } from "@/lib/auth/adapter";
import { ensureDatabaseSeeded } from "@/db/seed";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_TTL_SECONDS,
} from "@/lib/auth/cookie";

export const { handlers, signIn } = NextAuth({
  adapter: crystalAdapter,
  secret: process.env.NEXTAUTH_SECRET,
  trustHost: true,
  session: { strategy: "database", maxAge: SESSION_TTL_SECONDS },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      // Safe here: only Google-verified emails pass `signIn`, and linkAccount
      // discards any password set before the email was verified.
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  // Only the session cookie is Strict. OAuth state/PKCE cookies must stay Lax,
  // or they are not sent when Google redirects back and sign-in fails.
  cookies: {
    sessionToken: { name: SESSION_COOKIE_NAME, options: SESSION_COOKIE_OPTIONS },
  },
  pages: { signIn: "/", error: "/" },
  callbacks: {
    async signIn({ profile }) {
      await ensureDatabaseSeeded();
      return profile?.email_verified === true;
    },
  },
});
