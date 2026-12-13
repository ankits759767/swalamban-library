/**
 * Server-side RBAC. The only source of a role is the `users` table, joined to
 * the caller's session row on every protected request.
 */
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { SessionUser, UserRole } from "@/types/crystal";
import { logSecurityEvent } from "@/lib/logger";

export const ALL_ROLES: UserRole[] = ["SUPER_ADMIN", "CO_ADMIN", "VIEWER", "STUDENT"];

export interface AuthorizedContext {
  user: SessionUser;
  ip: string;
  userAgent: string;
}

export type RbacCheckResult =
  | { authorized: true; context: AuthorizedContext }
  | { authorized: false; response: NextResponse };

export function extractRequestMeta(req: NextRequest): { ip: string; userAgent: string } {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "127.0.0.1";
  const userAgent = req.headers.get("user-agent") || "unknown";
  return { ip, userAgent };
}

function deny(error: string, status: 401 | 403): RbacCheckResult {
  return { authorized: false, response: NextResponse.json({ error }, { status }) };
}

export async function requireRole(
  req: NextRequest,
  allowedRoles: UserRole[]
): Promise<RbacCheckResult> {
  const { ip, userAgent } = extractRequestMeta(req);
  const dbUser = await getSessionUser(req);

  if (!dbUser) return deny("Authentication required. Please sign in.", 401);

  if (dbUser.lockedUntil && dbUser.lockedUntil.getTime() > Date.now()) {
    return deny("Account is temporarily locked due to security policy.", 403);
  }

  const role = dbUser.role as UserRole;
  if (!allowedRoles.includes(role)) {
    logSecurityEvent("RBAC_FORBIDDEN_403", {
      userId: dbUser.id,
      actualRole: role,
      requiredRoles: allowedRoles,
      path: req.nextUrl.pathname,
      ip,
    });
    return deny("Not authorized to perform this action.", 403);
  }

  return {
    authorized: true,
    context: {
      user: {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role,
        studentId: dbUser.studentId,
      },
      ip,
      userAgent,
    },
  };
}
