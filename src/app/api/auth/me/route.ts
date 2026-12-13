/** Returns the signed-in user, read from the database. Never from the client. */
import { NextRequest, NextResponse } from "next/server";
import { ensureDatabaseSeeded } from "@/db/seed";
import { ALL_ROLES, requireRole } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureDatabaseSeeded();
    const check = await requireRole(req, ALL_ROLES);
    if (!check.authorized) return NextResponse.json({ user: null });
    return NextResponse.json({ user: check.context.user });
  } catch {
    return NextResponse.json({ error: "Could not verify your sign-in. Please try again." }, { status: 401 });
  }
}
