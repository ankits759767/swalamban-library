import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { authTokens } from "@/db/schema";

export const TOKEN_TTL_MS = 30 * 60_000;
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function issueToken(userId: number, purpose: "verify" | "reset") {
  const token = randomBytes(32).toString("hex");
  await db.delete(authTokens).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose)));
  await db.insert(authTokens).values({ tokenHash: hashToken(token), userId, purpose, expiresAt: new Date(Date.now() + TOKEN_TTL_MS) });
  return token;
}

export async function consumeToken(token: string, purpose: "verify" | "reset") {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return db.transaction(async (tx) => {
    const [row] = await tx.delete(authTokens).where(and(eq(authTokens.tokenHash, hashToken(token)), eq(authTokens.purpose, purpose), gt(authTokens.expiresAt, new Date()))).returning();
    return row || null;
  });
}
