/**
 * Security Purpose:
 * Centralized frontend HTTP client (`apiFetch`) that enforces:
 * 1. `credentials: "include"` so httpOnly SameSite=Strict session cookies are sent.
 * 2. Automatic Double-Submit CSRF token header (`x-csrf-token`) on mutations.
 * 3. 401 sends the user back to the LoginGate.
 * 4. Automatic 403 "Not authorized" toast and sanitized error messages.
 */

let cachedCsrfToken: string | null = null;
let csrfPromise: Promise<string | null> | null = null;

type UnauthorizedCallback = () => void;
type ForbiddenCallback = (message: string) => void;

let onUnauthorizedHandler: UnauthorizedCallback | null = null;
let onForbiddenHandler: ForbiddenCallback | null = null;

export function registerApiSecurityHandlers(handlers: {
  onUnauthorized?: UnauthorizedCallback;
  onForbidden?: ForbiddenCallback;
}): void {
  if (handlers.onUnauthorized) {
    onUnauthorizedHandler = handlers.onUnauthorized;
  }
  if (handlers.onForbidden) {
    onForbiddenHandler = handlers.onForbidden;
  }
}

export async function ensureCsrfToken(forceRefresh = false): Promise<string | null> {
  if (cachedCsrfToken && !forceRefresh) {
    return cachedCsrfToken;
  }
  if (csrfPromise && !forceRefresh) {
    return csrfPromise;
  }

  csrfPromise = (async () => {
    try {
      const res = await fetch("/api/auth/csrf", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { csrfToken?: string };
      cachedCsrfToken = data.csrfToken || null;
      return cachedCsrfToken;
    } catch {
      return null;
    } finally {
      csrfPromise = null;
    }
  })();

  return csrfPromise;
}

export async function apiFetch(
  input: string,
  init: RequestInit = {},
  options: { skipAuthRedirect?: boolean; isRetry?: boolean } = {}
): Promise<Response> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers || {});

  if (!headers.has("Content-Type") && init.body && typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const token = await ensureCsrfToken();
    if (token) {
      headers.set("x-csrf-token", token);
    }
  }

  const response = await fetch(input, {
    ...init,
    method,
    headers,
    credentials: "include",
  });

  if (response.status === 401 && !input.startsWith("/api/auth")) {
    if (!options.skipAuthRedirect && onUnauthorizedHandler) {
      onUnauthorizedHandler();
    }
    return response;
  }

  if (response.status === 403) {
    // If CSRF cookie expired, refresh CSRF token once
    if (!options.isRetry && method !== "GET") {
      await ensureCsrfToken(true);
    }
    if (onForbiddenHandler) {
      onForbiddenHandler("Not authorized to perform this action.");
    }
  }

  return response;
}
