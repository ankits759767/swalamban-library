"use client";

import { useEffect, useState } from "react";

type State = "loading" | "ready" | "unavailable";

/** Full-page navigation: Google OAuth cannot run through `fetch`. */
export default function GoogleButton() {
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/config", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { google: false }))
      .then((json: { google?: boolean }) => {
        if (active) setState(json.google ? "ready" : "unavailable");
      })
      .catch(() => {
        if (active) setState("unavailable");
      });
    return () => {
      active = false;
    };
  }, []);

  if (state === "loading") return null;

  return (
    <div className="space-y-3">
      {state === "ready" ? (
        // eslint-disable-next-line @next/next/no-html-link-for-pages
        <a
          href="/api/auth/google"
          className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl bg-white text-slate-800 border border-slate-300 font-bold text-sm shadow hover:bg-slate-50 transition"
        >
          <span className="font-extrabold text-[#4285F4]">G</span> Continue with Google
        </a>
      ) : (
        <button
          type="button"
          disabled
          title="Google sign-in is not available yet"
          className="w-full flex items-center justify-center gap-2.5 py-3 rounded-xl bg-white/70 text-slate-500 border border-slate-300 font-bold text-sm cursor-not-allowed"
        >
          <span className="font-extrabold text-slate-400">G</span> Google sign-in coming soon
        </button>
      )}
      <div className="flex items-center gap-3 text-[11px] text-slate-500">
        <span className="h-px flex-1 bg-[#4B5320]/25" />
        or use email and password
        <span className="h-px flex-1 bg-[#4B5320]/25" />
      </div>
    </div>
  );
}
