/** Starts Google sign-in server-side, so the browser needs no NextAuth client. */
import { NextRequest } from "next/server";
import { signIn } from "@/auth";
import { ensureDatabaseSeeded } from "@/db/seed";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  await ensureDatabaseSeeded();
  await signIn("google", { redirectTo: "/" });
}
