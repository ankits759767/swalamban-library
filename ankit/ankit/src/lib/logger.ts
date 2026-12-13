/**
 * Security Purpose:
 * Structured JSON logger with automatic recursive PII and secret redaction.
 * Prevents leaking passwords, tokens, Aadhaar/ID numbers, and gateway secrets
 * into stdout/stderr or external log aggregators (Sentry / Datadog).
 */

export type SecurityEventType =
  | "AUTH_LOGIN_SUCCESS"
  | "AUTH_LOGIN_FAILED"
  | "AUTH_ACCOUNT_LOCKED"
  | "AUTH_SIGNUP"
  | "AUTH_LOGOUT"
  | "AUTH_TOKEN_ROTATED"
  | "RBAC_FORBIDDEN_403"
  | "CSRF_VALIDATION_FAILED"
  | "RATE_LIMIT_EXCEEDED"
  | "ROLE_CHANGED"
  | "SUPER_ADMIN_ALERT"
  | "PAYMENT_MUTATION"
  | "SETTINGS_MUTATION"
  | "API_ERROR";

const REDACTED_KEY_PATTERNS = [
  /password/i,
  /token/i,
  /secret/i,
  /idproof/i,
  /id_proof/i,
  /aadhaar/i,
  /cookie/i,
  /authorization/i,
  /razorpay_key/i,
];

function shouldRedactKey(key: string): boolean {
  return REDACTED_KEY_PATTERNS.some((regex) => regex.test(key));
}

export function scrubSensitiveData(input: unknown): unknown {
  if (input === null || input === undefined) {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => scrubSensitiveData(item));
  }
  if (typeof input === "object") {
    const record = input as Record<string, unknown>;
    const scrubbed: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (shouldRedactKey(k)) {
        scrubbed[k] = "[REDACTED]";
      } else {
        scrubbed[k] = scrubSensitiveData(v);
      }
    }
    return scrubbed;
  }
  return input;
}

export function logSecurityEvent(
  event: SecurityEventType,
  meta: Record<string, unknown> = {}
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level:
      event.includes("FAILED") ||
      event.includes("FORBIDDEN") ||
      event.includes("LOCKED") ||
      event.includes("ALERT") ||
      event.includes("ERROR")
        ? "WARN"
        : "INFO",
    service: "crystaldesk-security",
    event,
    meta: scrubSensitiveData(meta),
  };

  // Output structured single-line JSON for SIEM / CloudWatch / Datadog ingestion
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

export function logSafeError(
  context: string,
  error: unknown,
  extra: Record<string, unknown> = {}
): void {
  const safeMessage =
    error instanceof Error ? error.message : "Unexpected internal error";
  logSecurityEvent("API_ERROR", {
    context,
    message: safeMessage,
    ...extra,
  });
}
