"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Armchair,
  Plus,
  Clock,
  Building2,
  Trash2,
  UserCheck,
  Sparkles,
  CheckCircle2,
  X,
  Wind,
  Sun,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import {
  AppStateData,
  SeatItem,
  UserRole,
} from "@/types/crystal";
import { apiFetch } from "@/lib/apiClient";

interface Props {
  data: AppStateData;
  role: UserRole;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function SeatAndShiftModule({
  data,
  role,
  onRefresh,
  notify,
}: Props) {
  const [selectedHallFilter, setSelectedHallFilter] = useState<number | "ALL">(
    "ALL"
  );
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>("ALL");
  const [selectedStatusFilter, setSelectedStatusFilter] =
    useState<string>("ALL");

  // Active seat being inspected/allotted
  const [activeSeat, setActiveSeat] = useState<SeatItem | null>(null);
  const [allotStatus, setAllotStatus] = useState<string>("Occupied");
  const [allotStudentId, setAllotStudentId] = useState<string>("");
  const [allotShiftId, setAllotShiftId] = useState<string>("");
  const [allotType, setAllotType] = useState<string>("Cabin");
  const [savingSeat, setSavingSeat] = useState(false);

  // Modals for adding Hall, Seat, or Shift
  const [showAddHallModal, setShowAddHallModal] = useState(false);
  const [newHallName, setNewHallName] = useState("");
  const [newHallFloor, setNewHallFloor] = useState("2nd Floor");
  const [newHallDesc, setNewHallDesc] = useState(
    "Soundproof study zone with individual power & high-speed Wi-Fi."
  );
  const [newHallAc, setNewHallAc] = useState(true);
  const [newHallCap, setNewHallCap] = useState("8");

  const [showAddShiftModal, setShowAddShiftModal] = useState(false);
  const [newShiftName, setNewShiftName] = useState("");
  const [newShiftStart, setNewShiftStart] = useState("08:00 AM");
  const [newShiftEnd, setNewShiftEnd] = useState("04:00 PM");
  const [newShiftPrice, setNewShiftPrice] = useState("1350");
  const [newShiftSeats, setNewShiftSeats] = useState("30");

  const [showAddSeatModal, setShowAddSeatModal] = useState(false);
  const [newSeatHallId, setNewSeatHallId] = useState<number>(
    data.halls[0]?.id || 1
  );
  const [newSeatNumber, setNewSeatNumber] = useState("");
  const [newSeatType, setNewSeatType] = useState("Cabin");

  const openSeatInspector = (seat: SeatItem) => {
    setActiveSeat(seat);
    const occupant = data.students.find((s) => s.seatId === seat.id);
    setAllotStatus(seat.status);
    setAllotType(seat.type);
    setAllotStudentId(occupant ? String(occupant.id) : "");
    setAllotShiftId(
      occupant?.shiftId
        ? String(occupant.shiftId)
        : String(data.shifts[0]?.id || "")
    );
  };

  const handleSaveSeatAllotment = async () => {
    if (!activeSeat) return;
    if (allotStatus === "Occupied" && !allotStudentId) {
      notify(
        "Please select a student to allot when marking a seat Occupied.",
        "error"
      );
      return;
    }

    try {
      setSavingSeat(true);
      const res = await apiFetch("/api/seats", {
        method: "POST",
        body: JSON.stringify({
          action: "allot_seat",
          seatId: activeSeat.id,
          status: allotStatus,
          type: allotType,
          studentId: allotStatus === "Occupied" ? Number(allotStudentId) : null,
          shiftId: allotShiftId ? Number(allotShiftId) : null,
        }),
      });
      if (!res.ok) {
        notify("Failed to update seat allotment", "error");
        return;
      }
      await onRefresh();
      notify(
        `Seat ${activeSeat.seatNumber} updated to ${allotStatus}!`,
        "success"
      );
      setActiveSeat(null);
    } finally {
      setSavingSeat(false);
    }
  };

  const handleCreateHall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHallName.trim()) {
      notify("Please enter a Hall / Room name.", "error");
      return;
    }
    const res = await apiFetch("/api/seats", {
      method: "POST",
      body: JSON.stringify({
        entity: "hall",
        name: newHallName,
        description: newHallDesc,
        floor: newHallFloor,
        hasAc: newHallAc,
        totalCapacity: Number(newHallCap || 8),
      }),
    });
    if (res.ok) {
      await onRefresh();
      setNewHallName("");
      setShowAddHallModal(false);
      notify(
        `Created ${newHallName} with numbered seats automatically!`,
        "success"
      );
    }
  };

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShiftName.trim() || !newShiftPrice) {
      notify("Shift name and monthly price are required.", "error");
      return;
    }
    const res = await apiFetch("/api/seats", {
      method: "POST",
      body: JSON.stringify({
        entity: "shift",
        name: newShiftName,
        startTime: newShiftStart,
        endTime: newShiftEnd,
        price: Number(newShiftPrice),
        totalSeats: Number(newShiftSeats || 30),
      }),
    });
    if (res.ok) {
      await onRefresh();
      setNewShiftName("");
      setShowAddShiftModal(false);
      notify(
        `Custom Shift "${newShiftName}" + Fee Plans created!`,
        "success"
      );
    }
  };

  const handleCreateSeat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSeatNumber.trim()) {
      notify("Please enter a seat number (e.g., A17 or D1).", "error");
      return;
    }
    const res = await apiFetch("/api/seats", {
      method: "POST",
      body: JSON.stringify({
        entity: "seat",
        hallId: newSeatHallId,
        seatNumber: newSeatNumber,
        type: newSeatType,
        status: "Available",
      }),
    });
    if (res.ok) {
      await onRefresh();
      setNewSeatNumber("");
      setShowAddSeatModal(false);
      notify(`Seat ${newSeatNumber.toUpperCase()} added to floor map!`, "success");
    }
  };

  const handleDeleteEntity = async (
    entity: "seat" | "shift" | "hall",
    id: number,
    label: string
  ) => {
    const res = await apiFetch(`/api/seats?entity=${entity}&id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onRefresh();
      if (entity === "seat") setActiveSeat(null);
      notify(`Deleted ${label} successfully.`, "info");
    }
  };

  const filteredSeats = data.seats.filter((seat) => {
    if (selectedHallFilter !== "ALL" && seat.hallId !== selectedHallFilter)
      return false;
    if (selectedTagFilter !== "ALL" && seat.type !== selectedTagFilter)
      return false;
    if (selectedStatusFilter !== "ALL" && seat.status !== selectedStatusFilter)
      return false;
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Header & Admin Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#00838F] dark:text-cyan-300">
            REAL-TIME FLOOR MATRIX & CUSTOM SHIFTS
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Visual Seat Allotment, Study Halls & Shift Engine
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setShowAddSeatModal(true)}
            className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-[#00838F] dark:text-cyan-300 flex items-center gap-1.5 hover:bg-white transition"
          >
            <Plus className="w-4 h-4" /> + Add Seat
          </button>
          {role === "SUPER_ADMIN" && (
            <>
              <button
                onClick={() => setShowAddHallModal(true)}
                className="px-4 py-2.5 rounded-xl crystal-glass text-xs font-bold text-[#00695C] dark:text-teal-300 flex items-center gap-1.5 hover:bg-white transition"
              >
                <Building2 className="w-4 h-4" /> + New Study Hall
              </button>
              <button
                onClick={() => setShowAddShiftModal(true)}
                className="water-ripple-btn crystal-hero-gradient text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md"
              >
                <Clock className="w-4 h-4" /> + Create Custom Shift
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Shift Availability Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {data.shifts.map((shift) => {
          const enrolledInShift = data.students.filter(
            (s) => s.shiftId === shift.id
          ).length;
          const remaining = Math.max(0, shift.totalSeats - enrolledInShift);
          const pct = Math.min(
            100,
            Math.round((enrolledInShift / Math.max(1, shift.totalSeats)) * 100)
          );
          return (
            <div
              key={shift.id}
              className="crystal-glass rounded-2xl p-4 flex flex-col justify-between relative group"
            >
              {role === "SUPER_ADMIN" && data.shifts.length > 1 && (
                <button
                  onClick={() =>
                    handleDeleteEntity("shift", shift.id, shift.name)
                  }
                  title="Delete Shift"
                  className="opacity-0 group-hover:opacity-100 absolute top-3 right-3 p-1.5 rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500 hover:text-white transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <div>
                <div className="text-xs font-bold text-[#00838F] dark:text-cyan-300 truncate pr-6">
                  {shift.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {shift.startTime} – {shift.endTime}
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-lg font-bold font-mono-code text-slate-900 dark:text-white">
                    {remaining}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      / {shift.totalSeats} free
                    </span>
                  </span>
                  <span className="text-xs font-bold font-mono-code text-[#00695C] dark:text-teal-300">
                    ₹{shift.price}/mo
                  </span>
                </div>
              </div>
              <div className="mt-2.5 w-full h-1.5 rounded-full bg-cyan-950/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#00838F] to-[#00695C]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar & Color Legend */}
      <div className="crystal-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedHallFilter("ALL")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              selectedHallFilter === "ALL"
                ? "crystal-hero-gradient text-white shadow"
                : "bg-white/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
            }`}
          >
            All Halls ({data.seats.length})
          </button>
          {data.halls.map((hall) => (
            <div key={hall.id} className="inline-flex items-center gap-1">
              <button
                onClick={() => setSelectedHallFilter(hall.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  selectedHallFilter === hall.id
                    ? "crystal-hero-gradient text-white shadow"
                    : "bg-white/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                {hall.name}
              </button>
              {role === "SUPER_ADMIN" && data.halls.length > 1 && (
                <button
                  onClick={() => handleDeleteEntity("hall", hall.id, hall.name)}
                  title={`Delete ${hall.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Tag & Status Filters */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#00838F]" />
            <select
              value={selectedTagFilter}
              onChange={(e) => setSelectedTagFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-800 border border-cyan-500/25 text-xs font-semibold"
            >
              <option value="ALL">All Tags (AC/Cabin/Window)</option>
              <option value="Cabin">Cabin</option>
              <option value="Window">Window</option>
              <option value="AC">AC</option>
              <option value="Non-AC">Non-AC</option>
            </select>

            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white/85 dark:bg-slate-800 border border-cyan-500/25 text-xs font-semibold"
            >
              <option value="ALL">All Statuses</option>
              <option value="Available">🟢 Available</option>
              <option value="Occupied">🔴 Occupied</option>
              <option value="Reserved">🟡 Reserved</option>
              <option value="Maintenance">⚪ Maintenance</option>
            </select>
          </div>
        </div>
      </div>

      {/* Visual Seat Grid */}
      <div className="crystal-glass-elevated rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Interactive Study Cabin & Seat Grid ({filteredSeats.length} Seats)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any seat card below to allot a student, switch shift, update AC/Window/Cabin tag, or toggle maintenance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50" />
              Available ({data.stats.availableSeats})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-500 shadow-sm shadow-red-500/50" />
              Occupied ({data.stats.occupiedSeats})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500 shadow-sm shadow-amber-500/50" />
              Reserved ({data.stats.reservedSeats})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-slate-400" />
              Maintenance ({data.stats.maintenanceSeats})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3.5">
          {filteredSeats.map((seat) => {
            const occupant = data.students.find((s) => s.seatId === seat.id);
            const hallObj = data.halls.find((h) => h.id === seat.hallId);

            const colorClasses =
              seat.status === "Available"
                ? "bg-emerald-500/12 border-emerald-500/40 hover:bg-emerald-500/20 text-emerald-950 dark:text-emerald-200"
                : seat.status === "Occupied"
                ? "bg-red-500/12 border-red-500/40 hover:bg-red-500/20 text-red-950 dark:text-red-200"
                : seat.status === "Reserved"
                ? "bg-amber-500/15 border-amber-500/45 hover:bg-amber-500/25 text-amber-950 dark:text-amber-200"
                : "bg-slate-400/20 border-slate-400/40 hover:bg-slate-400/30 text-slate-700 dark:text-slate-300";

            const dotColor =
              seat.status === "Available"
                ? "bg-emerald-500"
                : seat.status === "Occupied"
                ? "bg-red-500"
                : seat.status === "Reserved"
                ? "bg-amber-500"
                : "bg-slate-400";

            return (
              <motion.button
                whileHover={{ y: -3 }}
                key={seat.id}
                type="button"
                onClick={() => openSeatInspector(seat)}
                className={`p-3.5 rounded-2xl border text-left transition flex flex-col justify-between min-h-[112px] relative ${colorClasses}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-mono-code font-bold text-sm flex items-center gap-1.5">
                    <span className={`w-2.5 h-2.5 rounded-full ${dotColor}`} />
                    {seat.seatNumber}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/70 dark:bg-slate-900/70">
                    {seat.type}
                  </span>
                </div>

                <div className="my-2">
                  {occupant ? (
                    <div>
                      <div className="text-xs font-bold truncate">
                        {occupant.name}
                      </div>
                      <div className="text-[10px] font-mono-code opacity-75">
                        {occupant.regNo}
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs font-medium opacity-75">
                      {seat.status === "Available"
                        ? "Ready to Allot"
                        : seat.status}
                    </div>
                  )}
                </div>

                <div className="text-[10px] opacity-65 truncate border-t border-current/10 pt-1 w-full">
                  {hallObj?.name.split("—")[0] || "Hall"}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Seat Allotment Modal */}
      <AnimatePresence>
        {activeSeat && (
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
              className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-lg w-full"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="text-xs font-mono-code font-bold text-[#00838F]">
                    SEAT INSPECTOR & ALLOTMENT
                  </span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    Configure Seat {activeSeat.seatNumber}
                  </h3>
                </div>
                <button
                  onClick={() => setActiveSeat(null)}
                  className="p-2 rounded-xl bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    Seat Availability Status
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      ["Available", "Occupied", "Reserved", "Maintenance"] as const
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setAllotStatus(st)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                          allotStatus === st
                            ? "bg-[#00838F] text-white border-transparent shadow"
                            : "bg-white/80 dark:bg-slate-800 border-cyan-500/20"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                    Seat Tag / Zone Type
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(["Cabin", "Window", "AC", "Non-AC"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setAllotType(t)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                          allotType === t
                            ? "bg-[#00695C] text-white border-transparent"
                            : "bg-white/80 dark:bg-slate-800 border-cyan-500/20"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                {allotStatus === "Occupied" && (
                  <>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                        Allot to Student *
                      </label>
                      <select
                        value={allotStudentId}
                        onChange={(e) => setAllotStudentId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                      >
                        <option value="">-- Choose Scholar --</option>
                        {data.students.map((stu) => (
                          <option key={stu.id} value={stu.id}>
                            {stu.name} ({stu.regNo}) — {stu.examTarget}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
                        Assign Study Shift
                      </label>
                      <select
                        value={allotShiftId}
                        onChange={(e) => setAllotShiftId(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                      >
                        {data.shifts.map((sh) => (
                          <option key={sh.id} value={sh.id}>
                            {sh.name} ({sh.startTime} - {sh.endTime}) • ₹
                            {sh.price}/mo
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-cyan-500/20 flex items-center justify-between">
                {role === "SUPER_ADMIN" ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteEntity(
                        "seat",
                        activeSeat.id,
                        `Seat ${activeSeat.seatNumber}`
                      )
                    }
                    className="px-3.5 py-2.5 rounded-xl bg-red-500/15 text-red-600 text-xs font-bold flex items-center gap-1.5 hover:bg-red-500 hover:text-white transition"
                  >
                    <Trash2 className="w-4 h-4" /> Delete Seat
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveSeat(null)}
                    className="px-4 py-2.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-xs font-bold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingSeat}
                    onClick={handleSaveSeatAllotment}
                    className="water-ripple-btn crystal-hero-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-lg"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {savingSeat ? "Saving..." : "Save Allotment"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Custom Shift Modal */}
      <AnimatePresence>
        {showAddShiftModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCreateShift}
              className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Create Custom Study Shift
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddShiftModal(false)}
                  className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Shift Name *
                </label>
                <input
                  type="text"
                  value={newShiftName}
                  onChange={(e) => setNewShiftName(e.target.value)}
                  placeholder="e.g., Afternoon Focus (8 Hrs)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Start Time *
                  </label>
                  <input
                    type="text"
                    value={newShiftStart}
                    onChange={(e) => setNewShiftStart(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    End Time *
                  </label>
                  <input
                    type="text"
                    value={newShiftEnd}
                    onChange={(e) => setNewShiftEnd(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Monthly Fee (INR) *
                  </label>
                  <input
                    type="number"
                    value={newShiftPrice}
                    onChange={(e) => setNewShiftPrice(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Total Seats in Shift *
                  </label>
                  <input
                    type="number"
                    value={newShiftSeats}
                    onChange={(e) => setNewShiftSeats(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddShiftModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-hero-gradient text-white px-5 py-2 rounded-xl text-xs font-bold"
                >
                  Create Shift & Fee Plans
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Hall Modal */}
      <AnimatePresence>
        {showAddHallModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCreateHall}
              className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Create New Study Hall / Zone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddHallModal(false)}
                  className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Hall / Zone Name *
                </label>
                <input
                  type="text"
                  value={newHallName}
                  onChange={(e) => setNewHallName(e.target.value)}
                  placeholder="e.g., Hall D — Executive UPSC Wing"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Floor
                  </label>
                  <input
                    type="text"
                    value={newHallFloor}
                    onChange={(e) => setNewHallFloor(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Auto-Generate Seats
                  </label>
                  <input
                    type="number"
                    max={16}
                    min={4}
                    value={newHallCap}
                    onChange={(e) => setNewHallCap(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={newHallDesc}
                  onChange={(e) => setNewHallDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddHallModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-hero-gradient text-white px-5 py-2 rounded-xl text-xs font-bold"
                >
                  Create Hall & Seats
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Individual Seat Modal */}
      <AnimatePresence>
        {showAddSeatModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCreateSeat}
              className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Add Custom Seat to Floor Map
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddSeatModal(false)}
                  className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Select Study Hall
                </label>
                <select
                  value={newSeatHallId}
                  onChange={(e) => setNewSeatHallId(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                >
                  {data.halls.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Seat Number *
                  </label>
                  <input
                    type="text"
                    value={newSeatNumber}
                    onChange={(e) => setNewSeatNumber(e.target.value)}
                    placeholder="e.g., A17"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Seat Tag
                  </label>
                  <select
                    value={newSeatType}
                    onChange={(e) => setNewSeatType(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                  >
                    <option value="Cabin">Cabin</option>
                    <option value="Window">Window</option>
                    <option value="AC">AC</option>
                    <option value="Non-AC">Non-AC</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSeatModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-hero-gradient text-white px-5 py-2 rounded-xl text-xs font-bold"
                >
                  Add Seat
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
