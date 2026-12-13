/** Tells the sign-in screen which sign-in methods are available. No secrets. */
import { NextResponse } from "next/server";
import { isGoogleConfigured } from "@/lib/googleAuth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ google: isGoogleConfigured() });
}
