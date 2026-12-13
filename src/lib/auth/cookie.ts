/** Edge-safe session cookie settings shared by NextAuth, route handlers and middleware. */
export const IS_PROD = process.env.NODE_ENV === "production";
export const SESSION_COOKIE_NAME = IS_PROD ? "__Host-swalamban_session" : "swalamban_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PROD,
  sameSite: "strict",
  path: "/",
} as const;
