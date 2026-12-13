/**
 * Optimistic gate only: checks that a session cookie exists and rate-limits.
 * It cannot query PostgreSQL, so real authentication and every role check
 * happen in `requireRole` inside each route handler.
 */
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/cookie";

interface RateWindow {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateWindow>();

function checkSlidingLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetSec: number } {
  const now = Date.now();
  const current = rateBuckets.get(key);

  if (!current || now >= current.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: limit - 1,
      resetSec: Math.ceil(windowMs / 1000),
    };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  rateBuckets.set(key, current);
  return {
    allowed: true,
    remaining: limit - current.count,
    resetSec: Math.ceil((current.resetAt - now) / 1000),
  };
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "127.0.0.1";

  // 1. Always allow platform healthcheck
  if (pathname === "/api/health") {
    return NextResponse.next();
  }

  const hasSession = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  const actorKey = `ip_${ip}`;

  // 2. Tiered API Rate Limiting
  if (pathname.startsWith("/api/auth")) {
    // Allow CSRF & session-check GETs higher ceiling, strict limit on POST mutations
    const isReadCheck = req.method === "GET";
    const rate = checkSlidingLimit(
      `auth_${isReadCheck ? "read" : "write"}_${ip}`,
      isReadCheck ? 60 : 15,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Rate limit exceeded. Try again in ${rate.resetSec} seconds.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.resetSec) },
        }
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/payment")) {
    const rate = checkSlidingLimit(`pay_${actorKey}`, 30, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Payment API rate limit exceeded (30 req/min). Retry in ${rate.resetSec}s.`,
        },
        { status: 429 }
      );
    }
  }

  if (pathname === "/api/state") {
    const rate = checkSlidingLimit(`state_${actorKey}`, 60, 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `State API rate limit exceeded (60 req/min). Retry in ${rate.resetSec}s.`,
        },
        { status: 429 }
      );
    }
  }

  // 3. Protect `/api/*` (except public `/api/admissions` and `/api/auth/*`)
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/admissions")) {
    if (!hasSession) {
      return NextResponse.json(
        { error: "Authentication required. Valid session cookie missing." },
        { status: 401 }
      );
    }
  }

  // 4. Protect `/admin/*` and `/student/*` page routes
  if (pathname.startsWith("/admin") || pathname.startsWith("/student")) {
    if (!hasSession) {
      const loginUrl = req.nextUrl.clone();
      loginUrl.pathname = "/";
      loginUrl.searchParams.set("login", "1");
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/admin/:path*", "/student/:path*"],
};
