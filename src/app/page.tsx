"use client";

import Image from "next/image";

/**
 * Security Purpose:
 * Root page (`HomePage`).
 * - `sessionUser` starts as `null` and is only set from a server response.
 * - The workspace renders only after `/api/auth/me` (or sign-in) verifies a session.
 * - Sign in with Google or email/password. All role checks happen on the server.
 */

import Link from "next/link";
import React, { useState, useEffect, useCallback } from "react";
import BrandLogo from "@/components/brand/BrandLogo";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  Armchair,
  CreditCard,
  QrCode,
  Plus,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Clock,
  Download,
  Search,
  Settings,
  KeyRound,
  BedDouble,
  Users,
  GraduationCap,
  Bell,
  Moon,
  Sun,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Info,
  ShieldCheck,
  Globe,
  FileSpreadsheet,
  X,
} from "lucide-react";
import {
  AppStateData,
  PaymentItem,
  SessionUser,
  StudentItem,
  UserRole,
} from "@/types/app";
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

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  CO_ADMIN: "Co-Admin",
  VIEWER: "Viewer",
  STUDENT: "Student",
};
const roleLabel = (role: string): string => ROLE_LABELS[role] ?? role;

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
    <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="app-surface-elevated rounded-3xl p-6 sm:p-10 max-w-md w-full border-2 border-[#4B5320]/35 shadow-2xl space-y-6"
      >
        <div className="text-center space-y-2">
          <BrandLogo size={68} className="mx-auto" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {BRAND_NAME}
          </h1>
          <p className="text-sm font-semibold text-[#4B5320] dark:text-lime-200">
            {authTab === "login"
              ? "Sign in to your account"
              : "Create your account"}
          </p>
        </div>

        {/* Mode Toggle: Sign In vs Create Scholar Account */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#4B5320]/5 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setAuthTab("login")}
            className={`py-2.5 rounded-lg text-xs font-bold transition ${
              authTab === "login"
                ? "bg-[#4B5320] text-white shadow"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setAuthTab("signup")}
            className={`py-2.5 rounded-lg text-xs font-bold transition ${
              authTab === "signup"
                ? "bg-[#4B5320] text-white shadow"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            Create Account
          </button>
        </div>

        <GoogleButton />

        <form onSubmit={onSubmit} className="space-y-4">
          {authTab === "signup" && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                Scholar Full Name *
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
              <span className="text-[10px] text-slate-500 mt-1 block">
                New accounts get view-only access until the academy approves them.
              </span>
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
              placeholder="you@example.com"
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
            {authTab === "signup" && (
              <span className="text-[10px] text-slate-500 mt-1 block">
                Policy: Min 12 characters with uppercase, lowercase, number, and
                symbol.
              </span>
            )}
          </div>

          <Link href="/account" className="block text-xs text-[#4B5320] font-semibold text-right">Forgot password / verify email</Link>
          <button
            type="submit"
            disabled={authLoading}
            className="w-full btn-shine brand-gradient text-white py-3.5 rounded-xl font-bold text-sm shadow-xl disabled:opacity-50"
          >
            {authLoading
              ? "Please wait..."
              : authTab === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>

        <div className="pt-3 border-t border-[#4B5320]/20 flex flex-wrap gap-3 items-center justify-between text-xs">
          <Link href="/account" className="font-bold text-[#4B5320] hover:underline">Forgot password / verify email</Link>
          <button
            type="button"
            onClick={() => onSwitchToPublic("landing")}
            className="font-bold text-[#4B5320] dark:text-lime-300 hover:underline flex items-center gap-1"
          >
            <Globe className="w-3.5 h-3.5" /> Public Website
          </button>
          <button
            type="button"
            onClick={() => onSwitchToPublic("admission")}
            className="font-bold text-[#3B4219] dark:text-lime-300 hover:underline flex items-center gap-1"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Online Admission Form
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default function HomePage() {
  const [data, setData] = useState<AppStateData | null>(null);
  const [publicCatalog, setPublicCatalog] = useState<AppStateData | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [darkMode, setDarkMode] = useState<boolean>(false);

  // Top-level mode: "workspace" | "landing" | "admission"
  const [viewMode, setViewMode] = useState<
    "workspace" | "landing" | "admission"
  >("landing");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  // SECURITY FIX #1: Default sessionUser is strictly `null` (never SUPER_ADMIN)
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);

  // Auth Modal / LoginGate State
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [authName, setAuthName] = useState<string>("");
  const [authLoading, setAuthLoading] = useState<boolean>(false);

  // Notification Drawer
  const [showNotifDrawer, setShowNotifDrawer] = useState<boolean>(false);

  // Student Directory Search
  const [studentSearch, setStudentSearch] = useState<string>("");

  // Global Payment Receive QR Modals
  const [globalReceiveOpen, setGlobalReceiveOpen] = useState<boolean>(false);
  const [globalReceiveStudent, setGlobalReceiveStudent] =
    useState<StudentItem | null>(null);
  const [globalMarkPaidTarget, setGlobalMarkPaidTarget] =
    useState<PaymentItem | null>(null);
  const [globalReceiptData, setGlobalReceiptData] =
    useState<FullReceiptPayload | null>(null);

  // Toast Notifications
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

  // Register global 401 and 403 handlers on `apiClient`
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
      // Safe fallback; never log stack trace to console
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

  // Hydrate session on mount from `GET /api/auth/me`
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await ensureCsrfToken();
        await fetchPublicCatalog();

        const params = new URLSearchParams(window.location.search);
        if (params.has("login")) setViewMode("workspace");
        if (params.has("admission")) setViewMode("admission");
        if (params.has("error")) {
          notify(
            params.get("error") === "google_unavailable"
              ? "Google sign-in is not available yet. Please use email and password."
              : "Google sign-in could not be completed. Please try again or use email and password.",
            "error"
          );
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
            setViewMode("workspace");
            setActiveTab(homeTab(meJson.user.role));
            await fetchAuthenticatedState();
          }
        }
      } catch {
        // Unauthenticated visitors remain at LoginGate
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
        verificationSent?: boolean;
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
      notify(authTab === "signup" ? (json.verificationSent ? "Account created. Check your email to verify student access." : "Account created. Use Account recovery to request email verification.") : `Authenticated as ${json.user.name} (${json.user.role})`, "success");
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
      // Proceed with local state cleanup
    } finally {
      setSessionUser(null);
      setData(null);
      setShowNotifDrawer(false);
      notify("Signed out and session token revoked.", "info");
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
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <div className="app-surface-elevated rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <BrandLogo size={72} className="mx-auto animate-pulse" />
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {BRAND_NAME}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Loading, please wait...
          </p>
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
      label: "Scholars Directory",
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

  const activePublicOrAuthData = data || publicCatalog || { halls: [], shifts: [], seats: [], students: [], feePlans: [], payments: [], paymentSettings: { upi_id: "set-your-upi@bank", display_name: "Swalamban Physical Academy", bank_account_name: "", bank_ifsc: "", qr_color: "#4B5320", qr_logo_url: "SPA", razorpay_key_id: "", razorpay_key_secret: "", library_address: "", library_phone: "" }, paymentLogs: [], auditLogs: [], attendance: [], hostelRooms: [], hostelBeds: [], notifications: [], users: [], stats: { totalStudents: 0, activeSeats: 0, occupiedSeats: 0, reservedSeats: 0, availableSeats: 0, maintenanceSeats: 0, todaysCollection: 0, totalRevenueCollected: 0, pendingFees: 0, expiringMemberships: 0, occupiedBeds: 0, totalBeds: 0 }, charts: { monthlyRevenue: [], admissionsTrend: [], seatOccupancy: [] } };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Floating Glassmorphic Toasts */}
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
                  : "bg-slate-900/90 text-lime-50 border-[#4B5320]/40"
              }`}
            >
              {t.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : t.type === "error" ? (
                <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-lime-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs font-medium leading-relaxed">
                {t.message}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* TOP GLOBAL HEADER BAR */}
      <header className="sticky top-0 z-40 app-surface border-b border-white/60 dark:border-[#4B5320]/20 px-4 sm:px-6 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode("landing")}
              className="rounded-2xl"
              aria-label="Go to home"
            >
              <BrandLogo size={42} />
            </button>
            <div>
              <span className="font-heading font-bold text-sm sm:text-lg tracking-tight text-slate-900 dark:text-white">
                {BRAND_NAME}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                {BRAND_TAGLINE} Management
              </p>
            </div>
          </div>

          {/* Center Mode Switcher */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white/60 dark:bg-slate-900/70 border border-[#4B5320]/25">
            <button
              onClick={() => setViewMode("landing")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === "landing"
                  ? "brand-gradient text-white shadow"
                  : "text-slate-700 dark:text-slate-300 hover:bg-white/60"
              }`}
            >
              <Globe className="w-3.5 h-3.5" /> Public Website
            </button>
            <button
              onClick={() => setViewMode("admission")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === "admission"
                  ? "brand-gradient text-white shadow"
                  : "text-slate-700 dark:text-slate-300 hover:bg-white/60"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Online Admission Form
            </button>
            <button
              onClick={() => setViewMode("workspace")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                viewMode === "workspace"
                  ? "brand-gradient text-white shadow"
                  : "text-slate-700 dark:text-slate-300 hover:bg-white/60"
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
            </button>
          </div>

          {/* Right Controls: Verified Session Badge, Notifications, Dark Mode, Sign In / Out */}
          <div className="flex items-center gap-2">
            {sessionUser && (
              <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{roleLabel(sessionUser.role)}</span>
              </div>
            )}

            {sessionUser && (
              <button
                onClick={() => setShowNotifDrawer(!showNotifDrawer)}
                className="relative p-2.5 rounded-xl app-surface text-slate-700 dark:text-slate-200 hover:bg-white transition"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2.5 rounded-xl app-surface text-slate-700 dark:text-slate-200 hover:bg-white transition"
              title="Toggle dark mode"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#4B5320]" />
              )}
            </button>

            {sessionUser ? (
              <button
                onClick={handleLogout}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 transition shadow"
                title="Sign Out & Revoke Session"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="px-3.5 py-2 rounded-xl bg-[#4B5320] hover:bg-[#3B4219] text-white text-xs font-bold flex items-center gap-1.5 transition shadow"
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
        <main className="flex-1">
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
        /* SECURITY GATE: Workspace NEVER renders without a server-verified sessionUser */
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
        <div className="flex-1 max-w-[1600px] w-full mx-auto flex flex-col lg:flex-row gap-6 px-4 sm:px-6 py-6">
          {/* COLLAPSIBLE GLASSMORPHIC SIDEBAR */}
          <aside
            className={`app-surface-elevated rounded-3xl p-4 flex flex-col justify-between transition-all duration-300 shrink-0 ${
              sidebarCollapsed ? "lg:w-20" : "lg:w-64"
            }`}
          >
            <div className="space-y-4">
              {!sidebarCollapsed && (
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#4B5320]/15 to-[#3B4219]/15 border border-[#4B5320]/25">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#3B4219] dark:text-lime-300">
                      VERIFIED {sessionUser.role.replace("_", " ")}
                    </span>
                    <ShieldCheck className="w-4 h-4 text-[#4B5320]" />
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {sessionUser.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {sessionUser.email}
                  </div>
                </div>
              )}

              {/* Navigation Links */}
              <nav className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
                {visibleNavItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      title={item.label}
                      className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-xs sm:text-sm font-bold transition shrink-0 ${
                        active
                          ? "brand-gradient text-white shadow-lg"
                          : "text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70"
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
                  onClick={() => setViewMode("admission")}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#3B4219]/15 text-[#3B4219] dark:text-lime-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#3B4219] hover:text-white transition"
                >
                  <Plus className="w-4 h-4" /> + New Online Admission
                </button>
              )}
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="p-2.5 rounded-xl bg-white/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-white transition"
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

          {/* WORKSPACE MAIN CONTENT CANVAS */}
          <main className="flex-1 min-w-0">
            {/* TAB 1: ADMIN & CO_ADMIN OVERVIEW DASHBOARD */}
            {activeTab === "dashboard" && (
              <div className="space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
                      REAL-TIME COMMAND CENTER
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
                      Library & Hostel Executive Overview
                    </h1>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => setViewMode("admission")}
                      className="btn-shine brand-gradient text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
                    >
                      <Plus className="w-4 h-4" /> Add Student
                    </button>
                    <button
                      onClick={() => setActiveTab("fees")}
                      className="px-4 py-2.5 rounded-xl app-surface text-xs font-bold text-[#4B5320] dark:text-lime-300 hover:bg-white transition flex items-center gap-1.5"
                    >
                      <CreditCard className="w-4 h-4" /> Collect Fee
                    </button>
                    <button
                      onClick={() => setActiveTab("qr")}
                      className="px-4 py-2.5 rounded-xl app-surface text-xs font-bold text-[#3B4219] dark:text-lime-300 hover:bg-white transition flex items-center gap-1.5"
                    >
                      <QrCode className="w-4 h-4" /> View / Scan QR
                    </button>
                    <button
                      onClick={() => setActiveTab("seats")}
                      className="px-4 py-2.5 rounded-xl app-surface text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white transition flex items-center gap-1.5"
                    >
                      <Armchair className="w-4 h-4" /> Add / Allot Seat
                    </button>
                  </div>
                </div>

                {/* 6 LIVE STATS CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                  {[
                    {
                      label: "Total Students",
                      value: data.stats.totalStudents,
                      sub: "+18% this month",
                      color: "text-[#4B5320] dark:text-lime-300",
                    },
                    {
                      label: "Active Seats",
                      value: `${data.stats.activeSeats} / ${data.seats.length}`,
                      sub: "Across 3 AC/Silent Halls",
                      color: "text-slate-900 dark:text-white",
                    },
                    {
                      label: "Occupied Seats",
                      value: `${data.stats.occupiedSeats}`,
                      sub: `${data.stats.availableSeats} Available Now`,
                      color: "text-emerald-600 dark:text-emerald-400",
                    },
                    {
                      label: "Today's Collection",
                      value: `₹${data.stats.todaysCollection.toLocaleString(
                        "en-IN"
                      )}`,
                      sub: "Verified via UPI QR",
                      color: "text-[#3B4219] dark:text-lime-300",
                    },
                    {
                      label: "Pending Fees",
                      value: `₹${data.stats.pendingFees.toLocaleString(
                        "en-IN"
                      )}`,
                      sub: "Click Collect Fee to settle",
                      color: "text-amber-600 dark:text-amber-400",
                    },
                    {
                      label: "Expiring Memberships",
                      value: data.stats.expiringMemberships,
                      sub: "Due within 7 days",
                      color: "text-red-600 dark:text-red-400",
                    },
                  ].map((kpi, idx) => (
                    <motion.div
                      whileHover={{ y: -3 }}
                      key={idx}
                      className="app-surface rounded-2xl p-4 flex flex-col justify-between"
                    >
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {kpi.label}
                      </span>
                      <div
                        className={`text-2xl font-bold font-mono-code my-1.5 ${kpi.color}`}
                      >
                        {kpi.value}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {kpi.sub}
                      </span>
                    </motion.div>
                  ))}
                </div>

                {/* 3 CHARTS ROW */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 app-surface-elevated rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          Monthly Revenue (Library + Hostel)
                        </h3>
                        <span className="text-xs font-mono-code font-bold text-[#4B5320] dark:text-lime-300">
                          Total: ₹
                          {data.stats.totalRevenueCollected.toLocaleString(
                            "en-IN"
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mb-6">
                        Combined monthly collections across study shifts and
                        residency beds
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
                              <div className="text-[10px] font-mono-code font-bold text-slate-600 dark:text-slate-300 mb-1 opacity-85 group-hover:opacity-100">
                                ₹{Math.round(item.total / 1000)}k
                              </div>
                              <div className="w-full max-w-[38px] h-36 bg-[#4B5320]/5 dark:bg-white/5 rounded-xl flex flex-col justify-end overflow-hidden p-0.5 gap-0.5">
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${hosHeight}%` }}
                                  transition={{ duration: 0.6, delay: i * 0.06 }}
                                  className="w-full bg-[#3B4219] rounded-t-md"
                                />
                                <motion.div
                                  initial={{ height: 0 }}
                                  animate={{ height: `${libHeight}%` }}
                                  transition={{ duration: 0.6, delay: i * 0.06 }}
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
                        Library Shifts
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-sm bg-[#3B4219]" />{" "}
                        Hostel Residency
                      </span>
                    </div>
                  </div>

                  {/* Seat Occupancy Donut Chart */}
                  <div className="lg:col-span-3 app-surface-elevated rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Seat Occupancy Split
                      </h3>
                      <p className="text-xs text-slate-500 mb-4">
                        Live status across {data.seats.length} study cabins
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
                          <span className="text-[10px] font-bold uppercase text-slate-500">
                            Occupied
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#4B5320]/15 text-xs">
                      {data.charts.seatOccupancy.map((seg, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between px-2 py-1 rounded-lg bg-white/50 dark:bg-slate-800/50"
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
                  <div className="lg:col-span-4 app-surface-elevated rounded-3xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          New Admissions Trend
                        </h3>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
                          <TrendingUp className="w-3.5 h-3.5" /> +24.8%
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mb-4">
                        Monthly scholar enrollments & hostel move-ins
                      </p>

                      <div className="h-48 w-full pt-2">
                        <svg viewBox="0 0 300 140" className="w-full h-full">
                          <defs>
                            <linearGradient
                              id="aquaArea"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="0%"
                                stopColor="#4B5320"
                                stopOpacity="0.38"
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
                              className="text-[#4B5320]/10 dark:text-white/10"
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
                                <path d={areaD} fill="url(#aquaArea)" />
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
                                      stroke="#3B4219"
                                      strokeWidth="2.5"
                                    />
                                    <text
                                      x={p.x}
                                      y={p.y - 9}
                                      textAnchor="middle"
                                      className="fill-slate-700 dark:fill-rose-200 text-[9px] font-bold"
                                    >
                                      {p.admissions}
                                    </text>
                                    <text
                                      x={p.x}
                                      y="138"
                                      textAnchor="middle"
                                      className="fill-slate-500 text-[9px]"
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

                    <div className="pt-3 border-t border-[#4B5320]/15 flex items-center justify-between text-xs text-slate-500">
                      <span>Peak Season: UPSC & NEET PG Batch</span>
                      <span className="font-bold text-[#4B5320] dark:text-lime-300">
                        96% Retention
                      </span>
                    </div>
                  </div>
                </div>

                {/* BOTTOM SPLIT: Recent Scholars Table + Recent Activity Feed */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 app-surface-elevated rounded-3xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                          Active Scholars & Instant A6 ID Card Print
                        </h3>
                        <p className="text-xs text-slate-500">
                          Click &quot;Receive Payment&quot; for UPI QR or &quot;A6 ID&quot; for printable pass.
                        </p>
                      </div>
                      <button
                        onClick={() => setActiveTab("students")}
                        className="text-xs font-bold text-[#4B5320] dark:text-lime-300 hover:underline"
                      >
                        View All ({data.students.length}) →
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#4B5320]/20 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-2.5">Scholar</th>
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
                                className="hover:bg-white/40 dark:hover:bg-slate-800/40 transition"
                              >
                                <td className="py-3 px-2.5">
                                  <div className="flex items-center gap-2.5">
                                    <Image unoptimized width={120} height={120}
                                      src={stu.photoUrl}
                                      alt={stu.name}
                                      className="w-8 h-8 rounded-xl object-cover border border-[#4B5320]"
                                    />
                                    <div>
                                      <div className="font-bold text-slate-900 dark:text-white">
                                        {stu.name}
                                      </div>
                                      <div className="text-[10px] font-mono-code text-slate-500">
                                        {stu.regNo} • {stu.examTarget}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-2.5">
                                  <span className="font-mono-code font-bold text-[#4B5320] dark:text-lime-300">
                                    Seat {seat?.seatNumber || "A1"}
                                  </span>
                                  <div className="text-[10px] text-slate-500">
                                    {shift?.name || "Full Day"}
                                  </div>
                                </td>
                                <td className="py-3 px-2.5 font-mono-code">
                                  {bed ? (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-[#3B4219] dark:text-lime-300 font-bold">
                                      {bed.bedNo}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">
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
                                      onClick={() => {
                                        setGlobalReceiveStudent(stu);
                                        setGlobalReceiveOpen(true);
                                      }}
                                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 transition shadow-xs"
                                    >
                                      <QrCode className="w-3 h-3" /> Receive
                                      Payment
                                    </button>
                                    <button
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
                                      className="px-2.5 py-1.5 rounded-xl bg-[#4B5320]/15 text-[#4B5320] dark:text-lime-300 font-bold text-[11px] inline-flex items-center gap-1 hover:bg-[#4B5320] hover:text-white transition"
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
                  <div className="lg:col-span-4 app-surface-elevated rounded-3xl p-6">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        Live Activity Feed
                      </h3>
                      <Clock className="w-4 h-4 text-[#4B5320]" />
                    </div>
                    <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                      {data.notifications.map((notif) => (
                        <div
                          key={notif.id}
                          className="p-3.5 rounded-2xl bg-white/75 dark:bg-slate-900/75 border border-[#4B5320]/20 text-xs"
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-[#3B4219] dark:text-lime-300">
                              {notif.title}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-slate-500">
                              {notif.type}
                            </span>
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                            {notif.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SUPER_ADMIN SECURITY & IMMUTABLE AUDIT TRAIL CONSOLE */}
                {sessionUser.role === "SUPER_ADMIN" && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-12 app-surface-elevated rounded-3xl p-6">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />{" "}
                          Activity History
                        </h3>
                        <span className="text-xs font-mono-code text-slate-500">
                          {(data.auditLogs || []).length} Events
                        </span>
                      </div>

                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs">
                        {(data.auditLogs || []).map((entry) => (
                          <div
                            key={entry.id}
                            className="p-3 rounded-xl bg-white/75 dark:bg-slate-900/75 border border-[#4B5320]/20 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono-code font-bold text-[#4B5320] dark:text-lime-300">
                                {entry.action}
                              </span>{" "}
                              <span className="text-slate-500">
                                on {entry.entityType}#{entry.entityId}
                              </span>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                Actor: {entry.actorEmail} ({entry.actorRole}) •
                                IP: {entry.ip}
                              </div>
                            </div>
                            <span className="text-[10px] font-mono-code text-slate-400">
                              {entry.createdAt.slice(0, 19).replace("T", " ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: VISUAL SEAT & SHIFT MANAGEMENT */}
            {activeTab === "seats" && (
              <SeatAndShiftModule
                data={data}
                role={sessionUser.role}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}

            {/* TAB 3 & 4: FEES + MULTI-PURPOSE QR HUB */}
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

            {/* TAB 5: HOSTEL MANAGEMENT MODULE */}
            {activeTab === "hostel" && (
              <HostelModule
                data={data}
                role={sessionUser.role}
                onRefresh={fetchAuthenticatedState}
                notify={notify}
              />
            )}

            {/* TAB 6: SCHOLARS DIRECTORY */}
            {activeTab === "students" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320] dark:text-lime-300">
                      COMPLETE MEMBER REGISTRY
                    </span>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                      Enrolled Scholars Directory ({data.students.length})
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative min-w-[250px]">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Search by Name, Reg No, Exam, Phone..."
                        className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white/85 dark:bg-slate-900 border border-[#4B5320]/30 text-xs"
                      />
                    </div>
                    <button
                      onClick={() => setViewMode("admission")}
                      className="btn-shine brand-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
                    >
                      <Plus className="w-4 h-4" /> + New Scholar Admission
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
                          className="app-surface-elevated rounded-3xl p-5 flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <Image unoptimized width={120} height={120}
                                  src={stu.photoUrl}
                                  alt={stu.name}
                                  className="w-14 h-14 rounded-2xl object-cover border-2 border-[#4B5320]"
                                />
                                <div>
                                  <span className="font-mono-code text-[11px] font-bold text-[#4B5320] dark:text-lime-300">
                                    {stu.regNo}
                                  </span>
                                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                                    {stu.name}
                                  </h3>
                                  <p className="text-xs text-slate-500">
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

                            <div className="grid grid-cols-2 gap-2.5 my-4 p-3.5 rounded-2xl bg-white/70 dark:bg-slate-900/70 border border-[#4B5320]/15 text-xs">
                              <div>
                                <span className="text-slate-400 block">
                                  Seat & Shift
                                </span>
                                <span className="font-bold text-slate-800 dark:text-white">
                                  {seat?.seatNumber || "Unassigned"} •{" "}
                                  {shift?.name.split(" ")[0] || "Full"}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">
                                  Hostel Bed
                                </span>
                                <span className="font-bold text-slate-800 dark:text-white">
                                  {bed?.bedNo || "Day Scholar"}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">
                                  KYC Proof
                                </span>
                                <span className="font-mono-code text-[11px] text-slate-700 dark:text-slate-300 truncate block">
                                  {stu.idProofType}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400 block">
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
                              onClick={() => {
                                setGlobalReceiveStudent(stu);
                                setGlobalReceiveOpen(true);
                              }}
                              className="btn-shine brand-gradient text-white py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <QrCode className="w-3.5 h-3.5" /> Receive Payment
                            </button>
                            <button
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
                              className="py-2 px-3 rounded-xl bg-[#4B5320]/15 text-[#4B5320] dark:text-lime-300 text-xs font-bold flex items-center justify-center gap-1 hover:bg-[#4B5320] hover:text-white transition"
                            >
                              <Download className="w-3.5 h-3.5" /> A6 ID
                            </button>
                            <button
                              onClick={() => {
                                setActiveTab("student_portal");
                              }}
                              className="py-2 px-3 rounded-xl app-surface text-xs font-bold text-[#3B4219] dark:text-lime-300"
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

            {/* TAB 7: PAYMENT SETTINGS (SUPER_ADMIN ONLY) */}
            {activeTab === "payment_settings" &&
              (sessionUser.role === "SUPER_ADMIN" || sessionUser.role === "CO_ADMIN") && (
                <PaymentSettingsView
                  data={data}
                  role={sessionUser.role}
                  byUser={sessionUser.name}
                  onRefresh={fetchAuthenticatedState}
                  notify={notify}
                />
              )}

            {/* TAB 8: STUDENT PORTAL VIEW */}
            {activeTab === "users" && sessionUser.role === "SUPER_ADMIN" && (
              <UsersTab users={data.users} onRefresh={fetchAuthenticatedState} notify={notify} />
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

      {/* GLOBAL PAYMENT RECEIVE QR MODALS (Only when authenticated) */}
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
              className="app-surface-elevated w-full max-w-md h-full p-6 flex flex-col justify-between"
            >
              <div className="overflow-y-auto space-y-4 pr-1">
                <div className="flex items-center justify-between pb-3 border-b border-[#4B5320]/20">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                      Notifications & Security Alerts
                    </h3>
                    <p className="text-xs text-slate-500">
                      Real-time admission, QR check-in, and fee due updates
                    </p>
                  </div>
                  <button
                    onClick={() => setShowNotifDrawer(false)}
                    className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {data.notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 rounded-2xl border text-xs ${
                      n.read
                        ? "bg-white/50 dark:bg-slate-900/50 border-[#4B5320]/15"
                        : "bg-white/90 dark:bg-slate-800 border-[#4B5320]/40 shadow-sm"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-[#4B5320] dark:text-lime-300">
                        {n.title}
                      </span>
                      <span className="text-[10px] font-mono-code text-slate-400">
                        {n.type}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {n.message}
                    </p>
                  </div>
                ))}
              </div>

              <button
                onClick={handleMarkNotificationsRead}
                className="w-full mt-4 py-3 rounded-xl bg-[#4B5320] text-white text-xs font-bold"
              >
                Mark All Notifications as Read
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AUTHENTICATION MODAL (When opened from Public Website / Admission View) */}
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
              className="app-surface-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-[#4B5320]">
                    {BRAND_NAME}
                  </span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    {authTab === "login"
                      ? "Sign In"
                      : "Create Scholar Account"}
                  </h3>
                </div>
                <button
                  onClick={() => setShowAuthModal(false)}
                  className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#4B5320]/5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setAuthTab("login")}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    authTab === "login"
                      ? "bg-[#4B5320] text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthTab("signup")}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    authTab === "signup"
                      ? "bg-[#4B5320] text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Create Account
                </button>
              </div>

              <GoogleButton />

              {/* No role field: the server assigns VIEWER. */}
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
                  className="w-full btn-shine brand-gradient text-white py-3 rounded-xl font-bold text-sm shadow-lg"
                >
                  {authLoading
                    ? "Verifying Credentials..."
                    : authTab === "login"
                    ? "Sign In to Workspace"
                    : "Register Scholar Account"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
