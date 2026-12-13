"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import BrandLogo from "@/components/brand/BrandLogo";
import { apiFetch, ensureCsrfToken } from "@/lib/apiClient";

function AccountForm() {
  const params = useSearchParams();
  const mode = params.get("mode") || "recover";
  const token = params.get("token") || "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void ensureCsrfToken(); }, []);
  async function submit(action: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const res = await apiFetch("/api/auth/account", { method: "POST", body: JSON.stringify({ action, email: email || undefined, token: token || undefined, password: password || undefined }) });
      const data = await res.json();
      if (!res.ok) setError(data.error || "Request failed."); else setMessage(data.message);
    } catch { setError("Unable to reach account service. Please retry."); }
    finally { setBusy(false); }
  }
  return <main className="min-h-screen flex items-center justify-center p-5"><section className="app-surface-elevated rounded-3xl p-7 sm:p-10 max-w-md w-full space-y-5"><BrandLogo size={64} className="mx-auto" /><h1 className="text-2xl font-bold text-center">Account recovery</h1><p className="text-sm text-slate-600">Verify your email to enable student access, or reset your password securely.</p>
    {mode === "verify" ? <button className="primary-action" disabled={busy || !token} onClick={() => submit("verify")}>{busy ? "Verifying…" : "Verify my email"}</button> : mode === "reset" ? <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit("reset"); }}><label className="block text-sm font-semibold" htmlFor="new-password">New password</label><input id="new-password" type="password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300" placeholder="12+ characters, upper/lower/digit/symbol" /><button className="primary-action" disabled={busy}>{busy ? "Saving…" : "Reset password"}</button></form> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit("reset-request"); }}><label htmlFor="email" className="block text-sm font-semibold">Registered email</label><input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full p-3 rounded-xl border border-slate-300" placeholder="you@example.com" /><button className="primary-action" disabled={busy}>Send password reset link</button><button type="button" className="secondary-action" disabled={busy || !email} onClick={() => submit("verify-request")}>Send email verification link</button></form>}
    {message && <p role="status" className="text-sm text-emerald-700 bg-emerald-50 p-3 rounded-xl">{message}</p>}{error && <p role="alert" className="text-sm text-red-700 bg-red-50 p-3 rounded-xl">{error}</p>}<Link href="/?login=1" className="block text-center text-sm font-semibold text-[#4B5320]">Back to sign in</Link><p className="text-xs text-slate-500">Links expire in 30 minutes. If email delivery is unavailable, contact academy reception.</p></section></main>;
}

export default function AccountPage() { return <Suspense fallback={<div className="p-8 text-center">Loading account recovery…</div>}><AccountForm /></Suspense>; }
