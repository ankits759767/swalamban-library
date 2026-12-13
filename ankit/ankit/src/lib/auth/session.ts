/**
 * Database-backed sessions in the `sessions` table (shared with NextAuth).
 * The cookie holds only a random token. The user and role are read from
 * PostgreSQL on every request, so demotions and logouts apply immediately.
 */
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import {
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  SESSION_TTL_SECONDS,
} from "@/lib/auth/cookie";

export type UserRow = typeof users.$inferSelect;

export async function createSession(res: NextResponse, userId: number): Promise<void> {
  const sessionToken = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await db.insert(sessions).values({ sessionToken, userId, expires });
  res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
    ...SESSION_COOKIE_OPTIONS,
    expires,
  });
}

export async function getSessionUser(req: NextRequest): Promise<UserRow | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const rows = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.sessionToken, token), gt(sessions.expires, new Date())));
  return rows[0]?.user ?? null;
}

/** Revokes the current session server-side and clears the cookie. */
export async function destroySession(req: NextRequest, res: NextResponse): Promise<void> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.sessionToken, token));
  }
  res.cookies.set(SESSION_COOKIE_NAME, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 });
}
