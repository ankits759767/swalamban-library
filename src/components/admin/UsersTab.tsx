"use client";

import React, { useState } from "react";
import { apiFetch } from "@/lib/apiClient";
import type { SessionUser, UserRole } from "@/types/app";

type AssignableRole = Exclude<UserRole, "SUPER_ADMIN">;
const ASSIGNABLE: AssignableRole[] = ["VIEWER", "CO_ADMIN", "STUDENT"];

interface Props {
  users: SessionUser[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function UsersTab({ users, onRefresh, notify }: Props) {
  const [password, setPassword] = useState("");
  const [reason, setReason] = useState("Authorized role assignment");
  const [busyId, setBusyId] = useState<number | null>(null);

  const changeRole = async (user: SessionUser, newRole: AssignableRole) => {
    if (!window.confirm(`Change ${user.email} from ${user.role} to ${newRole}?`)) return;
    setBusyId(user.id);
    try {
      const res = await apiFetch("/api/admin/users/role", {
        method: "POST",
        body: JSON.stringify({
          targetUserId: user.id,
          newRole,
          reason,
          adminPassword: password || undefined,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        notify(json.error || "Role change rejected.", "error");
        return;
      }
      notify(json.message || "Role updated.", "success");
      await onRefresh();
    } catch {
      notify("Network error while changing role.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const verifyIdentity = async (user: SessionUser) => {
    if (!window.confirm(`Confirm that you have verified ${user.email} against an ID document?`)) return;
    setBusyId(user.id);
    try {
      const res = await apiFetch("/api/admin/users/verify", { method: "POST", body: JSON.stringify({ userId: user.id, adminPassword: password || undefined, reason }) });
      const json = await res.json(); notify(json.message || json.error, res.ok ? "success" : "error"); if (res.ok) await onRefresh();
    } finally { setBusyId(null); }
  };

  const input =
    "w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-xs";

  return (
    <div className="app-surface-elevated rounded-3xl p-6 space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Users & Roles</h2>
        <p className="text-xs text-slate-500">Every change is written to the audit log.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-xs font-bold">
          Reason for change
          <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <label className="text-xs font-bold">
          Your password (leave empty if you only use Google)
          <input
            type="password"
            autoComplete="current-password"
            className={input}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      </div>
      <div className="space-y-2">
        {users.map((u) => (
          <div
            key={u.id}
            className="p-3 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-[#4B5320]/20 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="min-w-0">
              <div className="font-bold truncate">{u.name}</div>
              <div className="text-slate-500 truncate">{u.email}</div>
            </div>
            {u.role === "SUPER_ADMIN" ? (
              <span className="font-bold text-[#4B5320]">SUPER_ADMIN</span>
            ) : (
              <div className="flex gap-2 items-center"><button onClick={() => verifyIdentity(u)} disabled={busyId === u.id} className="px-3 py-2 rounded-xl bg-[#4B5320] text-white font-bold">Verify identity</button><select
                aria-label={`Role for ${u.email}`}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 font-bold"
                value={u.role}
                disabled={busyId === u.id}
                onChange={(e) => {
                  const next = ASSIGNABLE.find((r) => r === e.target.value);
                  if (next) void changeRole(u, next);
                }}
              >
                {ASSIGNABLE.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select></div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
