"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Info,
} from "lucide-react";
import { AppStateData } from "@/types/app";
import StudentPortalView from "@/components/StudentPortalView";
import { apiFetch } from "@/lib/apiClient";
import { useSessionUser } from "@/components/auth/useSessionUser";

export default function StudentMyFeesPage() {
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

  const user = useSessionUser(["SUPER_ADMIN", "CO_ADMIN", "STUDENT"]);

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
          <div className="text-sm font-bold">Loading My Fees & UPI QR...</div>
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

      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="px-4 py-2 rounded-xl app-surface text-xs font-bold text-[#4B5320] flex items-center gap-2 hover:bg-white transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
        <Link
          href="/admin/fees"
          className="px-4 py-2 rounded-xl app-surface text-xs font-bold text-[#3B4219]"
        >
          Switch to Admin Fees View →
        </Link>
      </div>

      <StudentPortalView
        data={data}
        role={user.role}
        loggedStudentId={user.studentId ?? data.students[0]?.id ?? null}
        onRefresh={fetchState}
        notify={notify}
      />
    </div>
  );
}
