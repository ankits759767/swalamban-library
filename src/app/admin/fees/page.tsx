"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Settings,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Info,
} from "lucide-react";
import { AppStateData } from "@/types/app";
import FeesAndQrModule from "@/components/FeesAndQrModule";
import { apiFetch } from "@/lib/apiClient";
import { useSessionUser } from "@/components/auth/useSessionUser";

export default function AdminFeesPage() {
  const [data, setData] = useState<AppStateData | null>(null);
  const [toast, setToast] = useState<{
    msg: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const notify = useCallback(
    (msg: string, type: "success" | "error" | "info" = "info") => {
      setToast({ msg, type });
      setTimeout(() => setToast(null), 4000);
    },
    []
  );

  const user = useSessionUser(["SUPER_ADMIN", "CO_ADMIN"]);

  const fetchState = useCallback(async () => {
    const res = await apiFetch("/api/state", { cache: "no-store" });
    if (res.ok) {
      const json: AppStateData = await res.json();
      setData(json);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void fetchState(), 0);
    return () => clearTimeout(timer);
  }, [fetchState]);

  if (!data || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="app-surface-elevated rounded-3xl p-8 text-center">
          <Sparkles className="w-8 h-8 text-[#4B5320] animate-spin mx-auto mb-3" />
          <div className="text-sm font-bold">
            Loading Admin Fees & Payment QR Console...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 p-4 rounded-2xl bg-slate-900 text-white shadow-2xl flex items-center gap-2.5 text-xs font-semibold">
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          ) : toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-400" />
          ) : (
            <Info className="w-4 h-4 text-lime-400" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="px-4 py-2 rounded-xl app-surface text-xs font-bold text-[#4B5320] flex items-center gap-2 hover:bg-white transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/settings/payment"
            className="px-4 py-2 rounded-xl app-surface text-xs font-bold text-[#3B4219] flex items-center gap-1.5"
          >
            <Settings className="w-3.5 h-3.5" /> Payment QR Settings
          </Link>
          <Link
            href="/student/my-fees"
            className="px-4 py-2 rounded-xl app-surface text-xs font-bold text-slate-700"
          >
            Student &quot;My Fees&quot; View →
          </Link>
        </div>
      </div>

      <FeesAndQrModule
        data={data}
        activeSubTab="fees"
        role={user.role}
        byUser={user.name}
        onRefresh={fetchState}
        notify={notify}
      />
    </div>
  );
}
