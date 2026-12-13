/**
 * Security Purpose:
 * Double-Submit Cookie CSRF protection using cryptographically random tokens
 * and constant-time comparison (`crypto.timingSafeEqual`) on state-changing
 * requests (POST, PUT, PATCH, DELETE).
 */
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { logSecurityEvent } from "@/lib/logger";

export const CSRF_COOKIE_NAME = "swalamban_csrf_token";
export const CSRF_HEADER_NAME = "x-csrf-token";

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function attachCsrfCookie(res: NextResponse, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  res.cookies.set(CSRF_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 12, // 12 hours
  });
}

export function validateCsrfRequest(req: NextRequest): {
  valid: boolean;
  response?: NextResponse;
} {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { valid: true };
  }

  const cookieToken = req.cookies.get(CSRF_COOKIE_NAME)?.value;
  const headerToken = req.headers.get(CSRF_HEADER_NAME);

  if (!cookieToken || !headerToken) {
    logSecurityEvent("CSRF_VALIDATION_FAILED", {
      reason: "Missing CSRF cookie or header",
      path: req.nextUrl.pathname,
      method,
    });
    return {
      valid: false,
      response: NextResponse.json(
        { error: "Your session has expired. Please refresh the page and try again." },
        { status: 403 }
      ),
    };
  }

  const cookieBuf = Buffer.from(cookieToken, "utf8");
  const headerBuf = Buffer.from(headerToken, "utf8");

  if (
    cookieBuf.length !== headerBuf.length ||
    !crypto.timingSafeEqual(cookieBuf, headerBuf)
  ) {
    logSecurityEvent("CSRF_VALIDATION_FAILED", {
      reason: "CSRF token mismatch",
      path: req.nextUrl.pathname,
      method,
    });
    return {
      valid: false,
      response: NextResponse.json(
        { error: "Your session has expired. Please refresh the page and try again." },
        { status: 403 }
      ),
    };
  }

  return { valid: true };
}
