/**
 * Security Purpose:
 * Issues a cryptographically random CSRF token in both the response body
 * and a SameSite=Strict httpOnly cookie for Double-Submit CSRF verification.
 */
import { NextRequest, NextResponse } from "next/server";
import {
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  attachCsrfCookie,
} from "@/lib/auth/csrf";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const existingToken = req.cookies.get(CSRF_COOKIE_NAME)?.value;
  const token = existingToken || generateCsrfToken();

  const res = NextResponse.json({ csrfToken: token });
  attachCsrfCookie(res, token);
  return res;
}
