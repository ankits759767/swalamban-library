"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/apiClient";
import type { SessionUser, UserRole } from "@/types/app";

/** The server-verified user for standalone pages. Redirects home if not allowed. */
export function useSessionUser(allowed: UserRole[]): SessionUser | null {
  const [user, setUser] = useState<SessionUser | null>(null);
  const key = allowed.join(",");
  useEffect(() => {
    void (async () => {
      const res = await apiFetch("/api/auth/me", { cache: "no-store" });
      const json = res.ok ? ((await res.json()) as { user: SessionUser | null }) : null;
      if (json?.user && key.split(",").includes(json.user.role)) setUser(json.user);
      else window.location.replace("/");
    })();
  }, [key]);
  return user;
}
