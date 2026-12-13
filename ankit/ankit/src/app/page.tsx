"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Armchair,
  CreditCard,
  QrCode,
  BedDouble,
  Users,
  GraduationCap,
  Bell,
  Moon,
  Sun,
  LogIn,
  LogOut,
  Shield,
  Plus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Info,
  TrendingUp,
  Download,
  Globe,
  FileSpreadsheet,
  X,
  Search,
  Settings,
  Lock,
  KeyRound,
} from "lucide-react";
import {
  AppStateData,
  PaymentItem,
  SessionUser,
  StudentItem,
  UserRole,
} from "@/types/crystal";
import LandingAndAdmissionView from "@/components/LandingAndAdmissionView";
import SeatAndShiftModule from "@/components/SeatAndShiftModule";
import FeesAndQrModule from "@/components/FeesAndQrModule";
import HostelModule from "@/components/HostelModule";
import StudentPortalView from "@/components/StudentPortalView";
import PaymentSettingsView from "@/components/payment/PaymentSettingsView";
import GoogleButton from "@/components/auth/GoogleButton";
import UsersTab from "@/components/admin/UsersTab";
import ViewerHome from "@/components/ViewerHome";
import ReceivePaymentModal from "@/components/payment/ReceivePaymentModal";
import MarkPaidModal from "@/components/payment/MarkPaidModal";
import ReceiptPDFModal, {
  FullReceiptPayload,
} from "@/components/payment/ReceiptPDF";
import { downloadPrintableA6IdCardPdf } from "@/lib/pdf-and-qr";
import {
  apiFetch,
  ensureCsrfToken,
  registerApiSecurityHandlers,
} from "@/lib/apiClient";

type WorkspaceTab =
  | "dashboard"
  | "seats"
  | "fees"
  | "qr"
  | "hostel"
  | "students"
  | "student_portal"
  | "payment_settings"
  | "users"
  | "viewer_home";

function homeTab(role: UserRole): WorkspaceTab {
  if (role === "STUDENT") return "student_portal";
  if (role === "VIEWER") return "viewer_home";
  return "dashboard";
}

interface ToastItem {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

interface LoginGateProps {
  authTab: "login" | "signup";
  setAuthTab: (t: "login" | "signup") => void;
  authEmail: string;
  setAuthEmail: (v: string) => void;
  authPassword: string;
  setAuthPassword: (v: string) => void;
  authName: string;
  setAuthName: (v: string) => void;
  authLoading: boolean;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onSwitchToPublic: (mode: "landing" | "admission") => void;
}

function ArmyLogoBadge({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const boxClass =
    size === "lg"
      ? "w-14 h-14 rounded-2xl"
      : size === "sm"
      ? "w-9 h-9 rounded-xl"
      : "w-10 h-10 rounded-2xl";
  const iconClass = size === "lg" ? "w-7 h-7" : "w-5 h-5";

  return (
    <div
      className={`${boxClass} crystal-hero-gradient text-[#F5E6C4] flex items-center justify-center shadow-lg shrink-0`}
    >
      <Shield className={iconClass} />
    </div>
  );
}

function LoginGate({
  authTab,
  setAuthTab,
  authEmail,
  setAuthEmail,
  authPassword,
  setAuthPassword,
  authName,
  setAuthName,
  authLoading,
  onSubmit,
  onSwitchToPublic,
}: LoginGateProps) {
  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-8 bg-[#FFE4EC]">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="crystal-glass-elevated rounded-3xl p-6 sm:p-10 max-w-md w-full border-2 border-[#4B5320]/30 shadow-2xl space-y-6"
      >
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <ArmyLogoBadge size="lg" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#4B5320]/15 text-[#2F3614] dark:text-[#F5E6C4] text-[11px] font-bold uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5" /> Swalamban Physical Academy
          </span>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {authTab === "login"
              ? "Sign In to Swalamban Physical Academy"
              : "Cadet / Scholar Registration"}
          </h1>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-pink-100/80 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setAuthTab("login")}
            className={`py-2.5 rounded-lg text-xs font-bold transition ${
              authTab === "login"
                ? "crystal-hero-gradient text-[#F5E6C4] shadow"
                : "text-slate-700 dark:text-slate-300"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setAuthTab("signup")}
            className={`py-2.5 rounded-lg text-xs font-bold transition ${
              authTab === "signup"
                ? "crystal-hero-gradient text-[#F5E6C4] shadow"
                : "text-slate-700 dark:text-slate-300"
            }`}
          >
            New Signup
          </button>
        </div>

        <GoogleButton />

        <form onSubmit={onSubmit} className="space-y-4">
          {authTab === "signup" && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={authName}
                onChange={(e) => setAuthName(e.target.value)}
                placeholder="Enter your full legal name"
                className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Registered Email Address *
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="you@swalambanacademy.in"
              className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              Password *
            </label>
            <input
              type="password"
              required
              autoComplete={
                authTab === "login" ? "current-password" : "new-password"
              }
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder={
                authTab === "signup"
                  ? "Min 12 chars, upper, lower, digit & symbol"
                  : "Enter your password"
              }
              className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={authLoading}
            className="w-full water-ripple-btn crystal-hero-gradient text-[#F5E6C4] py-3.5 rounded-xl font-bold text-sm shadow-xl disabled:opacity-50"
          >
            {authLoading
              ? "Signing in..."
              : authTab === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>

        <div className="pt-3 border-t border-[#4B5320]/20 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => onSwitchToPublic("landing")}
            className="font-bold text-[#4B5320] dark:text-pink-200 hover:underline flex items-center gap-1"
          >
            <Globe className="w-3.5 h-3.5" /> Public Website
          </button>
          <button
            type="button"
            onClick={() => onSwitchToPublic("admission")}
            className="font-bold text-[#2F3614] dark:text-pink-200 hover:underline flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Online Admission Form
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default function SwalambanAcademyPage() {
  const [data, setData] = useState<AppStateData | null>(null);
  const [publicCatalog, setPublicCatalog] = useState<AppStateData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  const [viewMode, setViewMode] = useState<
    "workspace" | "landing" | "admission"
  >("workspace");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);

  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [authName, setAuthName] = useState<string>("");
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  const [showNotifDrawer, setShowNotifDrawer] = useState<boolean>(false);
  const [studentSearch, setStudentSearch] = useState<string>("");

  const [globalReceiveOpen, setGlobalReceiveOpen] = useState<boolean>(false);
  const [globalReceiveStudent, setGlobalReceiveStudent] =
    useState<StudentItem | null>(null);
  const [globalMarkPaidTarget, setGlobalMarkPaidTarget] =
    useState<PaymentItem | null>(null);
  const [globalReceiptData, setGlobalReceiptData] =
    useState<FullReceiptPayload | null>(null);

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (message: string, type: "success" | "error" | "info" = "info") => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  useEffect(() => {
    registerApiSecurityHandlers({
      onUnauthorized: () => {
        setSessionUser(null);
        setData(null);
      },
      onForbidden: (msg) => {
        notify(msg || "Not authorized", "error");
      },
    });
  }, [notify]);

  const fetchPublicCatalog = useCallback(async () => {
    try {
      const res = await apiFetch(
        "/api/admissions",
        { method: "GET", cache: "no-store" },
        { skipAuthRedirect: true }
      );
      if (res.ok) {
        const json = (await res.json()) as AppStateData;
        setPublicCatalog(json);
      }
    } catch {
      // Safe fallback
    }
  }, []);

  const fetchAuthenticatedState = useCallback(async () => {
    try {
      const res = await apiFetch(
        "/api/state",
        { method: "GET", cache: "no-store" },
        { skipAuthRedirect: true }
      );
      if (!res.ok) {
        return;
      }
      const json = (await res.json()) as AppStateData;
      setData(json);
    } catch {
      notify("Unable to synchronize workspace data.", "error");
    }
  }, [notify]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await ensureCsrfToken();
        await fetchPublicCatalog();

        const params = new URLSearchParams(window.location.search);
        if (params.has("error")) {
          notify("Google sign-in failed. Please try again.", "error");
          window.history.replaceState(null, "", window.location.pathname);
        }

        const meRes = await apiFetch(
          "/api/auth/me",
          { method: "GET", cache: "no-store" },
          { skipAuthRedirect: true }
        );

        if (meRes.ok) {
          const meJson = (await meRes.json()) as { user: SessionUser };
          if (mounted && meJson.user) {
            setSessionUser(meJson.user);
            setActiveTab(homeTab(meJson.user.role));
            await fetchAuthenticatedState();
          }
        }
      } catch {
        // Stay at LoginGate
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [fetchAuthenticatedState, fetchPublicCatalog, notify]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setAuthLoading(true);
      const payload =
        authTab === "login"
          ? {
              action: "login",
              email: authEmail,
              password: authPassword,
            }
          : {
              action: "signup",
              name: authName,
              email: authEmail,
              password: authPassword,
            };

      const res = await apiFetch(
        "/api/auth",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        { skipAuthRedirect: true }
      );

      const json = (await res.json()) as {
        user?: SessionUser;
        error?: string;
      };

      if (!res.ok || !json.user) {
        notify(json.error || "Authentication failed.", "error");
        return;
      }

      setSessionUser(json.user);
      setShowAuthModal(false);
      setAuthPassword("");
      setViewMode("workspace");
      setActiveTab(homeTab(json.user.role));
      await fetchAuthenticatedState();
      notify(`Welcome ${json.user.name} (${json.user.role})`, "success");
    } catch {
      notify("Unable to reach authentication service.", "error");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch("/api/auth", {
        method: "POST",
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // Local cleanup
    } finally {
      setSessionUser(null);
      setData(null);
      setShowNotifDrawer(false);
      notify("Signed out.", "info");
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await apiFetch("/api/payments", {
        method: "POST",
        body: JSON.stringify({ action: "mark_notifications_read" }),
      });
      await fetchAuthenticatedState();
      notify("All notifications marked as read.", "info");
    } catch {
      notify("Failed to update notifications.", "error");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-[#FFE4EC]">
        <div className="crystal-glass-elevated rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <div className="flex justify-center">
            <ArmyLogoBadge size="lg" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Loading Swalamban Physical Academy...
          </h2>
          <div className="space-y-2 pt-2">
            <div className="h-3 rounded-full bg-[#4B5320]/20 animate-pulse w-full" />
            <div className="h-3 rounded-full bg-[#4B5320]/20 animate-pulse w-4/5 mx-auto" />
          </div>
        </div>
      </div>
    );
  }

  const unreadCount = data
    ? data.notifications.filter((n) => !n.read).length
    : 0;

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: UserRole[];
  }> = [
    {
      id: "dashboard",
      label: "Admin Analytics",
      icon: LayoutDashboard,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "seats",
      label: "Seats, Halls & Shifts",
      icon: Armchair,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "fees",
      label: "Fees & UPI Billing",
      icon: CreditCard,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "qr",
      label: "3-in-1 QR Code Hub",
      icon: QrCode,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "hostel",
      label: "Hostel & Bed Grid",
      icon: BedDouble,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "students",
      label: "Cadets Directory",
      icon: Users,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "payment_settings",
      label: "Payment QR Settings",
      icon: Settings,
      roles: ["SUPER_ADMIN", "CO_ADMIN"],
    },
    {
      id: "users",
      label: "Users",
      icon: KeyRound,
      roles: ["SUPER_ADMIN"],
    },
    {
      id: "viewer_home",
      label: "Overview",
      icon: LayoutDashboard,
      roles: ["VIEWER"],
    },
    {
      id: "student_portal",
      label: "Student Dashboard",
      icon: GraduationCap,
      roles: ["SUPER_ADMIN", "CO_ADMIN", "STUDENT"],
    },
  ];

  const visibleNavItems = sessionUser
    ? navItems.filter((item) => item.roles.includes(sessionUser.role))
    : [];

  const activePublicOrAuthData = data || publicCatalog;

  return (
    <div className="min-h-screen flex flex-col bg-[#FFE4EC]">
      {/* Floating Toasts */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className={`pointer-events-auto p-4 rounded-2xl shadow-2xl border flex items-start gap-3 backdrop-blur-xl ${
                t.type === "success"
                  ? "bg-emerald-950/90 text-emerald-50 border-emerald-400/40"
                  : t.type === "error"
                  ? "bg-red-950/90 text-red-50 border-red-400/40"
                  : "bg-slate-900/90 text-pink-50 border-pink-300/40"
              }`}
            >
              {t.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : t.type === "error" ? (
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-pink-300 shrink-0 mt-0.5" />
              )}
              <div className="text-xs font-medium leading-relaxed">
                {t.message}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* TOP GLOBAL HEADER BAR */}
      <header className="sticky top-0 z-40 crystal-glass border-b border-pink-200/80 dark:border-pink-400/20 px-4 sm:px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setViewMode("landing")}
              aria-label="Swalamban Physical Academy Home"
            >
              <ArmyLogoBadge size="md" />
            </button>
            <div>
              <span className="font-heading font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white">
                Swalamban Physical Academy
              </span>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 hidden sm:block">
                Physical Training, Study Library & Hostel Management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white/75 dark:bg-slate-900/70 border border-[#4B5320]/20">
            <button
              type="button"
              onClick={() => setViewMode("landing")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === "landing"
                  ? "crystal-hero-gradient text-[#F5E6C4] shadow"
                  : "text-slate-700 dark:text-slate-300 hover:bg-pink-100/70"
              }`}
            >
              <Globe className="w-3.5 h-3.5" /> Public Website
            </button>
            <button
              type="button"
              onClick={() => setViewMode("admission")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === "admission"
                  ? "crystal-hero-gradient text-[#F5E6C4] shadow"
                  : "text-slate-700 dark:text-slate-300 hover:bg-pink-100/70"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Online Admission Form
            </button>
            <button
              type="button"
              onClick={() => setViewMode("workspace")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === "workspace"
                  ? "crystal-hero-gradient text-[#F5E6C4] shadow"
                  : "text-slate-700 dark:text-slate-300 hover:bg-pink-100/70"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" /> Workspace
            </button>
          </div>

          <div className="flex items-center gap-2">
            {sessionUser && (
              <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#4B5320]/15 border border-[#4B5320]/30 text-xs font-bold text-[#2F3614] dark:text-pink-200">
                <span>{sessionUser.role}</span>
              </div>
            )}

            {sessionUser && (
              <button
                type="button"
                onClick={() => setShowNotifDrawer(!showNotifDrawer)}
                className="relative p-2.5 rounded-xl crystal-glass text-slate-700 dark:text-slate-200 hover:bg-white transition"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl crystal-glass text-slate-700 dark:text-slate-200 hover:bg-white transition"
              title="Toggle Theme"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#4B5320]" />
              )}
            </button>

            {sessionUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition shadow"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-3.5 py-2 rounded-xl crystal-hero-gradient text-[#F5E6C4] text-xs font-bold flex items-center gap-1.5 transition shadow"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN BODY */}
      {viewMode !== "workspace" && activePublicOrAuthData ? (
        <main className="flex-1 bg-[#FFE4EC]">
          <LandingAndAdmissionView
            data={activePublicOrAuthData}
            mode={viewMode}
            setMode={setViewMode}
            onRefresh={
              sessionUser ? fetchAuthenticatedState : fetchPublicCatalog
            }
            notify={notify}
            onOpenAuthModal={() => setShowAuthModal(true)}
          />
        </main>
      ) : !sessionUser || !data ? (
        <LoginGate
          authTab={authTab}
          setAuthTab={setAuthTab}
          authEmail={authEmail}
          setAuthEmail={setAuthEmail}
          authPassword={authPassword}
          setAuthPassword={setAuthPassword}
          authName={authName}
          setAuthName={setAuthName}
          authLoading={authLoading}
          onSubmit={handleAuthSubmit}
          onSwitchToPublic={(m) => setViewMode(m)}
        />
      ) : (
        <div className="flex-1 max-w-[1600px] w-full mx-auto flex flex-col lg:flex-row gap-6 px-4 sm:px-6 py-6 bg-[#FFE4EC]">
          {/* SIDEBAR */}
          <aside
            className={`crystal-glass-elevated rounded-3xl p-4 flex flex-col justify-between transition-all duration-300 shrink-0 ${
              sidebarCollapsed ? "lg:w-20" : "lg:w-64"
            }`}
          >
            <div className="space-y-4">
              {!sidebarCollapsed && (
                <div className="p-3.5 rounded-2xl bg-[#4B5320]/10 border border-[#4B5320]/25">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#2F3614] dark:text-[#F5E6C4]">
                      {sessionUser.role.replace("_", " ")}
                    </span>
                    <Shield className="w-4 h-4 text-[#4B5320]" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {sessionUser.name}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {sessionUser.email}
                  </div>
                </div>
              )}

              <nav className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
                {visibleNavItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      title={item.label}
                      className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs sm:text-sm font-bold transition shrink-0 ${
                        active
                          ? "crystal-hero-gradient text-[#F5E6C4] shadow-lg"
                          : "text-slate-800 dark:text-slate-200 hover:bg-pink-100/80 dark:hover:bg-slate-800/70"
                      }`}
                    >
                      <item.icon className="w-5 h-5 shrink-0" />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="hidden lg:flex flex-col gap-2 pt-4 border-t border-[#4B5320]/20">
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setViewMode("admission")}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#4B5320]/15 text-[#2F3614] dark:text-[#F5E6C4] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#4B5320] hover:text-[#F5E6C4] transition"
                >
                  <Plus className="w-4 h-4" /> + New Online Admission
                </button>
              )}
              <button
                type="button"
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center hover:bg-white transition"
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <ChevronLeft className="w-4 h-4" /> Collapse Sidebar
                  </div>
                )}
              </button>
            </div>
          </aside>

          {/* WORKSPACE MAIN CONTENT */}
          <main className="flex-1 min-w-0">
            {activeTab === "dashboard" && (
              <div className="space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-[#F5E6C4]">
                      SWALAMBAN PHYSICAL ACADEMY
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                      Training, Library & Hostel Overview
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("admission")}
                      className="water-ripple-btn crystal-hero-gradient text-[#F5E6C4] px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
                    >
                      <Plus className="w-4 h-4" /> Add Cadet
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("fees")}
                      className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-[#2F3614] dark:text-[#F5E6C4] hover:bg-white transition flex items-center gap-1.5"
                    >
                      <CreditCard className="w-4 h-4" /> Collect Fee
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("qr")}
                      className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-[#2F3614] dark:text-[#F5E6C4] hover:bg-white transition flex items-center gap-1.5"
                    >
                      <QrCode className="w-4 h-4" /> View / Scan QR
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("seats")}
                      className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-white transition flex items-center gap-1.5"
                    >
                      <Armchair className="w-4 h-4" /> Add / Allot Seat
                    </button>
                  </div>
                </div>

                {/* 6 LIVE STATS CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                  {[
                    {
                      label: "Total Cadets",
                      value: data.stats.totalStudents,
                      sub: "+18% this month",
                      color: "text-[#4B5320] dark:text-[#F5E6C4]",
                    },
                    {
                      label: "Active Seats",
                      value: `${data.stats.activeSeats} / ${data.seats.length}`,
                      sub: "Across 3 Study Halls",
                      color: "text-slate-900 dark:text-white",
                    },
                    {
                      label: "Occupied Seats",
                      value: `${data.stats.occupiedSeats}`,
                      sub: `${data.stats.availableSeats} Available Now`,
                      color: "text-emerald-700 dark:text-emerald-400",
                    },
                    {
                      label: "Today's Collection",
                      value: `₹${data.stats.todaysCollection.toLocaleString(
                        "en-IN"
                      )}`,
                      sub: "Verified via UPI QR",
                      color: "text-[#2F3614] dark:text-pink-200",
                    },
                    {
                      label: "Pending Fees",
                      value: `₹${data.stats.pendingFees.toLocaleString(
                        "en-IN"
                      )}`,
                      sub: "Click Collect Fee to settle",
                      color: "text-amber-700 dark:text-amber-400",
                    },
                    {
                      label: "Expiring Memberships",
                      value: data.stats.expiringMemberships,
                      sub: "Due within 7 days",
                      color: "text-red-700 dark:text-red-400",
                    },
                  ].map((kpi, idx) => (
                    <motion.div
                      whileHover={{ y: -3 }}
                      key={idx}
                      className="crystal-glass rounded-2xl p-4 flex flex-col justify-between"
                    >
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                        {kpi.label}
                      </span>
                      <div
                        className={`text-2xl font-bold font-mono-code my-1.5 ${kpi.color}`}
                      >
                        {kpi.value}
                      </div>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">
                        {kpi.sub}
                      </span>
                    </motion.div>
                  ))}
                </div>

                {/* 3 CHARTS ROW */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 crystal-glass-elevated rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Monthly Revenue (Academy + Hostel)
                        </h3>
                        <span className="text-xs font-mono-code font-bold text-[#4B5320] dark:text-[#F5E6C4]">
                          Total: ₹
                          {data.stats.totalRevenueCollected.toLocaleString(
                            "en-IN"
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mb-6">
                        Combined monthly collections across batches and hostel beds
                      </p>

                      <div className="h-52 flex items-end justify-between gap-3 pt-4 px-2">
                        {data.charts.monthlyRevenue.map((item, i) => {
                          const maxVal = 120000;
                          const libHeight = Math.min(
                            100,
                            Math.round((item.library / maxVal) * 100)
                          );
                          const hosHeight = Math.min(
                            100,
                            Math.round((item.hostel / maxVal) * 100)
                          );
                          return (
                            <div
                              key={i}
                              className="flex-1 flex flex-col items-center group"
                            >
                              <div className="text-[10px] font-mono-code font-bold text-slate-700 dark:text-slate-300 mb-1 opacity-85 group-hover:opacity-100">
                                ₹{Math.round(item.total / 1000)}k
                              </div>
                              <div className="w-full max-w-[38px] h-36 bg-[#4B5320]/10 dark:bg-white/5 rounded-xl flex flex-col justify-end overflow-hidden p-0.5 gap-0.5">
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${hosHeight}%` }}
                                  transition={{
                                    duration: 0.6,
                                    delay: i * 0.06,
                                  }}
                                  className="w-full bg-[#2F3614] rounded-t-md"
                                />
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${libHeight}%` }}
                                  transition={{
                                    duration: 0.6,
                                    delay: i * 0.06,
                                  }}
                                  className="w-full bg-[#4B5320] rounded-b-md"
                                />
                              </div>
                              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mt-2">
                                {item.month}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[#4B5320]/15 flex items-center justify-center gap-6 text-xs font-semibold">
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-[#4B5320]" />{" "}
                        Academy & Library
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-[#2F3614]" />{" "}
                        Hostel Residency
                      </span>
                    </div>
                  </div>

                  {/* Seat Occupancy Donut Chart */}
                  <div className="lg:col-span-3 crystal-glass-elevated rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Seat Occupancy Split
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mb-4">
                        Live status across {data.seats.length} study seats
                      </p>

                      <div className="relative w-44 h-44 mx-auto my-2">
                        <svg
                          viewBox="0 0 100 100"
                          className="w-full h-full -rotate-90"
                        >
                          {(() => {
                            const total = Math.max(1, data.seats.length);
                            let cumulative = 0;
                            return data.charts.seatOccupancy.map((seg, idx) => {
                              const pct = (seg.value / total) * 100;
                              const dashArray = `${pct * 2.513} ${251.3}`;
                              const dashOffset = -cumulative * 2.513;
                              cumulative += pct;
                              return (
                                <circle
                                  key={idx}
                                  cx="50"
                                  cy="50"
                                  r="40"
                                  fill="transparent"
                                  stroke={seg.color}
                                  strokeWidth="12"
                                  strokeDasharray={dashArray}
                                  strokeDashoffset={dashOffset}
                                />
                              );
                            });
                          })()}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-2xl font-bold font-mono-code text-slate-900 dark:text-white">
                            {Math.round(
                              (data.stats.occupiedSeats /
                                Math.max(1, data.seats.length)) *
                                100
                            )}
                            %
                          </span>
                          <span className="text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400">
                            Occupied
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#4B5320]/15 text-xs">
                      {data.charts.seatOccupancy.map((seg, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-2 py-1 rounded-lg bg-white/70 dark:bg-slate-800/50"
                        >
                          <span className="flex items-center gap-1.5 font-medium">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: seg.color }}
                            />
                            {seg.label}
                          </span>
                          <span className="font-mono-code font-bold">
                            {seg.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Admissions Trend Line Chart */}
                  <div className="lg:col-span-4 crystal-glass-elevated rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          New Admissions Trend
                        </h3>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          <TrendingUp className="w-3.5 h-3.5" /> +24.8%
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mb-4">
                        Monthly cadet enrollments & hostel move-ins
                      </p>

                      <div className="h-48 w-full pt-2">
                        <svg viewBox="0 0 300 140" className="w-full h-full">
                          <defs>
                            <linearGradient
                              id="armyArea"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="0%"
                                stopColor="#4B5320"
                                stopOpacity="0.35"
                              />
                              <stop
                                offset="100%"
                                stopColor="#4B5320"
                                stopOpacity="0.0"
                              />
                            </linearGradient>
                          </defs>
                          {[25, 60, 95, 125].map((y, idx) => (
                            <line
                              key={idx}
                              x1="15"
                              y1={y}
                              x2="285"
                              y2={y}
                              stroke="currentColor"
                              className="text-[#4B5320]/15 dark:text-white/10"
                              strokeDasharray="3 3"
                            />
                          ))}
                          {(() => {
                            const pts = data.charts.admissionsTrend.map(
                              (d, idx) => {
                                const x = 25 + idx * 50;
                                const y = 125 - (d.admissions / 42) * 100;
                                return { x, y, ...d };
                              }
                            );
                            if (pts.length === 0) return null;
                            const pathD = pts
                              .map(
                                (p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`
                              )
                              .join(" ");
                            const areaD = `${pathD} L ${
                              pts[pts.length - 1].x
                            } 125 L ${pts[0].x} 125 Z`;

                            return (
                              <>
                                <path d={areaD} fill="url(#armyArea)" />
                                <path
                                  d={pathD}
                                  fill="none"
                                  stroke="#4B5320"
                                  strokeWidth="3"
                                  strokeLinecap="round"
                                />
                                {pts.map((p, i) => (
                                  <g key={i}>
                                    <circle
                                      cx={p.x}
                                      cy={p.y}
                                      r="4.5"
                                      fill="#FFFFFF"
                                      stroke="#2F3614"
                                      strokeWidth="2.5"
                                    />
                                    <text
                                      x={p.x}
                                      y={p.y - 9}
                                      textAnchor="middle"
                                      className="fill-slate-800 dark:fill-pink-100 text-[9px] font-bold"
                                    >
                                      {p.admissions}
                                    </text>
                                    <text
                                      x={p.x}
                                      y="138"
                                      textAnchor="middle"
                                      className="fill-slate-600 text-[9px]"
                                    >
                                      {p.month}
                                    </text>
                                  </g>
                                ))}
                              </>
                            );
                          })()}
                        </svg>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#4B5320]/15 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                      <span>Physical & Written Batch</span>
                      <span className="font-bold text-[#4B5320] dark:text-[#F5E6C4]">
                        96% Retention
                      </span>
                    </div>
                  </div>
                </div>

                {/* BOTTOM SPLIT: Active Cadets Table + Recent Activity Feed */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 crystal-glass-elevated rounded-3xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                          Active Cadets & Instant A6 ID Card Print
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Click &quot;Receive Payment&quot; for UPI QR or &quot;A6 ID&quot; for printable pass.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("students")}
                        className="text-xs font-bold text-[#4B5320] dark:text-[#F5E6C4] hover:underline"
                      >
                        View All ({data.students.length}) →
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#4B5320]/20 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                            <th className="py-3 px-2.5">Cadet</th>
                            <th className="py-3 px-2.5">Seat & Shift</th>
                            <th className="py-3 px-2.5">Hostel Bed</th>
                            <th className="py-3 px-2.5">Status</th>
                            <th className="py-3 px-2.5 text-right">
                              Quick Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#4B5320]/10 text-xs">
                          {data.students.slice(0, 6).map((stu) => {
                            const seat = data.seats.find(
                              (s) => s.id === stu.seatId
                            );
                            const shift = data.shifts.find(
                              (sh) => sh.id === stu.shiftId
                            );
                            const bed = data.hostelBeds.find(
                              (b) => b.id === stu.hostelBedId
                            );
                            return (
                              <tr
                                key={stu.id}
                                className="hover:bg-pink-50/70 dark:hover:bg-slate-800/40 transition"
                              >
                                <td className="py-3 px-2.5">
                                  <div className="flex items-center gap-2.5">
                                    <img
                                      src={stu.photoUrl}
                                      alt={stu.name}
                                      className="w-8 h-8 rounded-xl object-cover border border-[#4B5320]"
                                    />
                                    <div>
                                      <div className="font-bold text-slate-900 dark:text-white">
                                        {stu.name}
                                      </div>
                                      <div className="text-[10px] font-mono-code text-slate-600 dark:text-slate-400">
                                        {stu.regNo} • {stu.examTarget}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-2.5">
                                  <span className="font-mono-code font-bold text-[#4B5320] dark:text-[#F5E6C4]">
                                    Seat {seat?.seatNumber || "A1"}
                                  </span>
                                  <div className="text-[10px] text-slate-600 dark:text-slate-400">
                                    {shift?.name || "Full Day"}
                                  </div>
                                </td>
                                <td className="py-3 px-2.5 font-mono-code">
                                  {bed ? (
                                    <span className="px-2 py-0.5 rounded-md bg-[#4B5320]/15 text-[#2F3614] dark:text-[#F5E6C4] font-bold">
                                      {bed.bedNo}
                                    </span>
                                  ) : (
                                    <span className="text-slate-500">
                                      Day Scholar
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-2.5">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                      stu.status === "Active"
                                        ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                        : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                    }`}
                                  >
                                    {stu.status}
                                  </span>
                                </td>
                                <td className="py-3 px-2.5 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setGlobalReceiveStudent(stu);
                                        setGlobalReceiveOpen(true);
                                      }}
                                      className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] inline-flex items-center gap-1 transition shadow-xs"
                                    >
                                      <QrCode className="w-3 h-3" /> Receive
                                      Payment
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        downloadPrintableA6IdCardPdf({
                                          regNo: stu.regNo,
                                          name: stu.name,
                                          fatherName: stu.fatherName,
                                          mobile: stu.mobile,
                                          email: stu.email,
                                          examTarget: stu.examTarget,
                                          shiftName: shift?.name || "Full Day",
                                          shiftTiming: shift
                                            ? `${shift.startTime} - ${shift.endTime}`
                                            : "06:00 AM - 10:00 PM",
                                          seatNumber: seat?.seatNumber || "A1",
                                          hostelBed: bed?.bedNo || "Day Scholar",
                                          feeStatus: "Verified",
                                          joinDate: stu.joinDate,
                                          expiryDate: stu.expiryDate,
                                        });
                                        notify(
                                          `Downloaded Printable A6 ID Card for ${stu.name}!`,
                                          "success"
                                        );
                                      }}
                                      className="px-2.5 py-1.5 rounded-xl bg-[#4B5320]/15 text-[#2F3614] dark:text-[#F5E6C4] font-bold text-[11px] inline-flex items-center gap-1 hover:bg-[#4B5320] hover:text-[#F5E6C4] transition"
                                    >
                                      <Download className="w-3 h-3" /> A6 ID
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Recent Activity Feed */}
                  <div className="lg:col-span-4 crystal-glass-elevated rounded-3xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        Live Academy Activity Feed
                      </h3>
                    </div>
                    <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                      {data.notifications.map((notif) => (
                        <div
                          key={notif.id}
                          className="p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-[#4B5320]/20 text-xs"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-[#2F3614] dark:text-[#F5E6C4]">
                              {notif.title}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#4B5320]/10 text-slate-600 dark:text-slate-300">
                              {notif.type}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            {notif.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "seats" && (
              <SeatAndShiftModule
                data={data}
                role={sessionUser.role}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}

            {(activeTab === "fees" || activeTab === "qr") && (
              <FeesAndQrModule
                data={data}
                activeSubTab={activeTab}
                role={sessionUser.role}
                byUser={sessionUser.name}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}

            {activeTab === "hostel" && (
              <HostelModule
                data={data}
                role={sessionUser.role}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}

            {activeTab === "students" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-[#F5E6C4]">
                      COMPLETE MEMBER REGISTRY
                    </span>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                      Enrolled Cadets Directory ({data.students.length})
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative min-w-[250px]">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Search by Name, Reg No, Exam, Phone..."
                        className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white/85 dark:bg-slate-900 border border-[#4B5320]/30 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewMode("admission")}
                      className="water-ripple-btn crystal-hero-gradient text-[#F5E6C4] px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
                    >
                      <Plus className="w-4 h-4" /> + New Cadet Admission
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                  {data.students
                    .filter((s) => {
                      if (!studentSearch.trim()) return true;
                      const q = studentSearch.toLowerCase();
                      return (
                        s.name.toLowerCase().includes(q) ||
                        s.regNo.toLowerCase().includes(q) ||
                        s.mobile.includes(q) ||
                        (s.examTarget || "").toLowerCase().includes(q)
                      );
                    })
                    .map((stu) => {
                      const seat = data.seats.find((s) => s.id === stu.seatId);
                      const shift = data.shifts.find(
                        (sh) => sh.id === stu.shiftId
                      );
                      const bed = data.hostelBeds.find(
                        (b) => b.id === stu.hostelBedId
                      );
                      return (
                        <div
                          key={stu.id}
                          className="crystal-glass-elevated rounded-3xl p-5 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src={stu.photoUrl}
                                  alt={stu.name}
                                  className="w-14 h-14 rounded-2xl object-cover border-2 border-[#4B5320]"
                                />
                                <div>
                                  <span className="font-mono-code text-[11px] font-bold text-[#4B5320] dark:text-[#F5E6C4]">
                                    {stu.regNo}
                                  </span>
                                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                    {stu.name}
                                  </h3>
                                  <p className="text-xs text-slate-600 dark:text-slate-300">
                                    {stu.examTarget} • +91 {stu.mobile}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  stu.status === "Active"
                                    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
                                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                }`}
                              >
                                {stu.status}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5 my-4 p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/70 border border-[#4B5320]/15 text-xs">
                              <div>
                                <span className="text-slate-500 block">
                                  Seat & Shift
                                </span>
                                <span className="font-bold text-slate-800 dark:text-white">
                                  {seat?.seatNumber || "Unassigned"} •{" "}
                                  {shift?.name.split(" ")[0] || "Full"}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block">
                                  Hostel Bed
                                </span>
                                <span className="font-bold text-slate-800 dark:text-white">
                                  {bed?.bedNo || "Day Scholar"}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block">
                                  KYC Proof
                                </span>
                                <span className="font-mono-code text-[11px] text-slate-700 dark:text-slate-300 truncate block">
                                  {stu.idProofType}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500 block">
                                  Valid Till
                                </span>
                                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                  {stu.expiryDate}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setGlobalReceiveStudent(stu);
                                setGlobalReceiveOpen(true);
                              }}
                              className="water-ripple-btn crystal-hero-gradient text-[#F5E6C4] py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <QrCode className="w-3.5 h-3.5" /> Receive Payment
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                downloadPrintableA6IdCardPdf({
                                  regNo: stu.regNo,
                                  name: stu.name,
                                  fatherName: stu.fatherName,
                                  mobile: stu.mobile,
                                  email: stu.email,
                                  examTarget: stu.examTarget,
                                  shiftName: shift?.name || "Full Day",
                                  shiftTiming: shift
                                    ? `${shift.startTime} - ${shift.endTime}`
                                    : "06:00 AM - 10:00 PM",
                                  seatNumber: seat?.seatNumber || "A1",
                                  hostelBed: bed?.bedNo || "Day Scholar",
                                  feeStatus: "Paid",
                                  joinDate: stu.joinDate,
                                  expiryDate: stu.expiryDate,
                                });
                                notify(
                                  `Printable A6 ID Card PDF downloaded for ${stu.name}!`,
                                  "success"
                                );
                              }}
                              className="py-2 px-3 rounded-xl bg-[#4B5320]/15 text-[#2F3614] dark:text-[#F5E6C4] text-xs font-bold flex items-center justify-center gap-1 hover:bg-[#4B5320] hover:text-[#F5E6C4] transition"
                            >
                              <Download className="w-3.5 h-3.5" /> A6 ID
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab("student_portal");
                              }}
                              className="py-2 px-3 rounded-xl crystal-glass text-xs font-bold text-[#2F3614] dark:text-[#F5E6C4]"
                            >
                              Portal
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {activeTab === "payment_settings" &&
              (sessionUser.role === "SUPER_ADMIN" ||
                sessionUser.role === "CO_ADMIN") && (
                <PaymentSettingsView
                  data={data}
                  role={sessionUser.role}
                  byUser={sessionUser.name}
                  onRefresh={fetchAuthenticatedState}
                  notify={notify}
                />
              )}

            {activeTab === "users" && sessionUser.role === "SUPER_ADMIN" && (
              <UsersTab
                users={data.users}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}

            {activeTab === "viewer_home" && <ViewerHome data={data} />}

            {activeTab === "student_portal" && (
              <StudentPortalView
                data={data}
                role={sessionUser.role}
                loggedStudentId={sessionUser.studentId}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}
          </main>
        </div>
      )}

      {/* GLOBAL PAYMENT RECEIVE QR MODALS */}
      {sessionUser && data && (
        <>
          <ReceivePaymentModal
            isOpen={globalReceiveOpen}
            onClose={() => setGlobalReceiveOpen(false)}
            data={data}
            preselectedStudent={globalReceiveStudent}
            role={sessionUser.role}
            byUser={sessionUser.name}
            onRefresh={fetchAuthenticatedState}
            onOpenMarkPaidModal={(pay) => {
              setGlobalReceiveOpen(false);
              setGlobalMarkPaidTarget(pay);
            }}
            onOpenReceiptModal={(pay) => {
              setGlobalReceiveOpen(false);
              const stu =
                data.students.find((s) => s.id === pay.studentId) ||
                data.students[0];
              const seat = data.seats.find((se) => se.id === stu?.seatId);
              const shift = data.shifts.find((sh) => sh.id === stu?.shiftId);
              setGlobalReceiptData({
                payment: pay,
                student: stu,
                seatNumber: seat?.seatNumber || "A1",
                shiftName: shift?.name || "Full Day",
                settings: data.paymentSettings,
              });
            }}
            notify={notify}
          />

          <MarkPaidModal
            payment={globalMarkPaidTarget}
            onClose={() => setGlobalMarkPaidTarget(null)}
            data={data}
            role={sessionUser.role}
            byUser={sessionUser.name}
            onRefresh={fetchAuthenticatedState}
            onSuccessOpenReceipt={(settled) => {
              const stu =
                data.students.find((s) => s.id === settled.studentId) ||
                data.students[0];
              const seat = data.seats.find((se) => se.id === stu?.seatId);
              const shift = data.shifts.find((sh) => sh.id === stu?.shiftId);
              setGlobalReceiptData({
                payment: settled,
                student: stu,
                seatNumber: seat?.seatNumber || "A1",
                shiftName: shift?.name || "Full Day",
                settings: data.paymentSettings,
              });
            }}
            notify={notify}
          />

          <ReceiptPDFModal
            data={globalReceiptData}
            onClose={() => setGlobalReceiptData(null)}
            notify={notify}
          />
        </>
      )}

      {/* NOTIFICATION DRAWER */}
      <AnimatePresence>
        {showNotifDrawer && data && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end"
          >
            <motion.div
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              className="crystal-glass-elevated w-full max-w-md h-full p-6 flex flex-col justify-between"
            >
              <div className="overflow-y-auto space-y-4 pr-1">
                <div className="flex items-center justify-between pb-3 border-b border-[#4B5320]/20">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Notifications & Updates
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Real-time admission, attendance, and fee updates
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNotifDrawer(false)}
                    className="p-2 rounded-xl bg-pink-100/80 dark:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-2xl border text-xs ${
                      n.read
                        ? "bg-white/70 dark:bg-slate-900/50 border-[#4B5320]/15"
                        : "bg-white/95 dark:bg-slate-800 border-[#4B5320]/40 shadow-sm"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-[#4B5320] dark:text-[#F5E6C4]">
                        {n.title}
                      </span>
                      <span className="text-[10px] font-mono-code text-slate-500">
                        {n.type}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleMarkNotificationsRead}
                className="w-full mt-4 py-3 rounded-xl crystal-hero-gradient text-[#F5E6C4] text-xs font-bold"
              >
                Mark All Notifications as Read
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AUTHENTICATION MODAL */}
      <AnimatePresence>
        {showAuthModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320]">
                    SWALAMBAN PHYSICAL ACADEMY
                  </span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    {authTab === "login"
                      ? "Sign In to Academy Portal"
                      : "Create Cadet Account"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="p-2 rounded-xl bg-pink-100/80 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-pink-100/80 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setAuthTab("login")}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    authTab === "login"
                      ? "crystal-hero-gradient text-[#F5E6C4]"
                      : "text-slate-700 dark:text-slate-300"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab("signup")}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    authTab === "signup"
                      ? "crystal-hero-gradient text-[#F5E6C4]"
                      : "text-slate-700 dark:text-slate-300"
                  }`}
                >
                  Create Account
                </button>
              </div>

              <GoogleButton />

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                {authTab === "signup" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder={
                      authTab === "signup"
                        ? "Min 12 chars, upper, lower, digit & symbol"
                        : "Enter your password"
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#4B5320]/30 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full water-ripple-btn crystal-hero-gradient text-[#F5E6C4] py-3 rounded-xl font-bold text-sm shadow-lg"
                >
                  {authLoading
                    ? "Signing in..."
                    : authTab === "login"
                    ? "Sign In"
                    : "Register Account"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}