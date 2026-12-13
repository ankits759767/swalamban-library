/** Starts Google sign-in server-side, so the browser needs no NextAuth client. */
import { NextRequest, NextResponse } from "next/server";
import { signIn } from "@/auth";
import { ensureDatabaseSeeded } from "@/db/seed";
import { isGoogleConfigured } from "@/lib/googleAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // Without credentials Google would show "Missing required parameter: client_id".
  // Send the visitor back to the sign-in screen with a clear message instead.
  if (!isGoogleConfigured()) {
    console.warn(
      "[auth] Google sign-in requested but GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are empty in .env"
    );
    return NextResponse.redirect(new URL("/?error=google_unavailable", req.nextUrl.origin));
  }
  await ensureDatabaseSeeded();
  await signIn("google", { redirectTo: "/" });
}
