/**
 * Turns the usual local-setup failures into a message the login screen can show.
 * Returns null in production so no server detail ever reaches a visitor.
 */
export function setupHint(error: unknown): string | null {
  if (process.env.NODE_ENV === "production") return null;

  const { code, cause, message } = (error ?? {}) as {
    code?: string;
    cause?: { code?: string };
    message?: string;
  };
  switch (code ?? cause?.code) {
    case "28P01":
      return "Database password is wrong. In the terminal run: npm run setup";
    case "3D000":
      return "Database does not exist yet. In the terminal run: npm run setup";
    case "ECONNREFUSED":
      return "PostgreSQL is not running. Start the PostgreSQL service, then try again.";
  }
  if (message?.startsWith("INITIAL_SUPER_ADMIN_PASSWORD")) {
    return "The admin password in .env is too weak. In the terminal run: npm run setup";
  }
  return null;
}
