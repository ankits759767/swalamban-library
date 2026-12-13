/** NextAuth adapter mapped onto this app's integer-id `users` table. */
import type { Adapter, AdapterAccountType, AdapterUser } from "next-auth/adapters";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, auditLog, sessions, users } from "@/db/schema";
import type { UserRow } from "@/lib/auth/session";

function toAdapterUser(row: UserRow): AdapterUser {
  return {
    id: String(row.id),
    name: row.name,
    email: row.email,
    emailVerified: row.emailVerified,
    image: row.image,
  };
}

async function findUser(id: number): Promise<AdapterUser | null> {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row ? toAdapterUser(row) : null;
}

export const crystalAdapter: Adapter = {
  async createUser(data) {
    const email = data.email.toLowerCase();
    // The role is fixed here. Nothing from Google or the client can set it.
    const [row] = await db
      .insert(users)
      .values({
        name: data.name || email.split("@")[0],
        email,
        image: data.image ?? null,
        role: "VIEWER",
      })
      .returning();
    await db.insert(auditLog).values({
      actorId: row.id,
      actorEmail: row.email,
      actorRole: row.role,
      action: "USER_SIGNUP_GOOGLE",
      entityType: "users",
      entityId: String(row.id),
      afterState: JSON.stringify({ role: row.role }),
    });
    return toAdapterUser(row);
  },

  getUser: (id) => findUser(Number(id)),

  async getUserByEmail(email) {
    const [row] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    return row ? toAdapterUser(row) : null;
  },

  async getUserByAccount({ provider, providerAccountId }) {
    const [row] = await db
      .select({ userId: accounts.userId })
      .from(accounts)
      .where(and(eq(accounts.provider, provider), eq(accounts.providerAccountId, providerAccountId)));
    return row ? findUser(row.userId) : null;
  },

  async updateUser(data) {
    const [row] = await db
      .update(users)
      .set({
        ...(data.name ? { name: data.name } : {}),
        ...(data.image !== undefined ? { image: data.image } : {}),
        ...(data.emailVerified !== undefined ? { emailVerified: data.emailVerified } : {}),
      })
      .where(eq(users.id, Number(data.id)))
      .returning();
    return toAdapterUser(row);
  },

  async linkAccount(account) {
    const userId = Number(account.userId);
    const [user] = await db.select().from(users).where(eq(users.id, userId));

    // A password set before the email was ever proven could belong to someone
    // who registered this address first. Drop it when Google proves ownership.
    if (user && !user.emailVerified) {
      await db
        .update(users)
        .set({ passwordHash: null, emailVerified: new Date() })
        .where(eq(users.id, userId));
      await db.delete(sessions).where(eq(sessions.userId, userId));
    }

    await db.insert(accounts).values({
      userId,
      type: account.type as AdapterAccountType,
      provider: account.provider,
      providerAccountId: account.providerAccountId,
    });
  },

  async createSession(session) {
    await db.insert(sessions).values({
      sessionToken: session.sessionToken,
      userId: Number(session.userId),
      expires: session.expires,
    });
    return session;
  },

  async getSessionAndUser(sessionToken) {
    const [row] = await db
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.sessionToken, sessionToken));
    if (!row) return null;
    return {
      session: {
        sessionToken: row.session.sessionToken,
        userId: String(row.session.userId),
        expires: row.session.expires,
      },
      user: toAdapterUser(row.user),
    };
  },

  async updateSession({ sessionToken, expires }) {
    if (expires) {
      await db.update(sessions).set({ expires }).where(eq(sessions.sessionToken, sessionToken));
    }
    return null;
  },

  async deleteSession(sessionToken) {
    await db.delete(sessions).where(eq(sessions.sessionToken, sessionToken));
  },
};
