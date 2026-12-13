"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  BedDouble,
  Plus,
  Users,
  Utensils,
  ShieldCheck,
  Trash2,
  CheckCircle2,
  X,
  Building,
  CreditCard,
} from "lucide-react";
import {
  AppStateData,
  HostelBedItem,
  UserRole,
} from "@/types/crystal";
import { apiFetch } from "@/lib/apiClient";

interface Props {
  data: AppStateData;
  role: UserRole;
  onRefresh: () => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

export default function HostelModule({
  data,
  role,
  onRefresh,
  notify,
}: Props) {
  // Active Bed Inspector
  const [activeBed, setActiveBed] = useState<HostelBedItem | null>(null);
  const [bedStatus, setBedStatus] = useState<string>("Occupied");
  const [bedStudentId, setBedStudentId] = useState<string>("");
  const [bedFoodPlan, setBedFoodPlan] = useState<string>(
    "Full Mess (3 Meals + Evening Tea)"
  );
  const [bedDeposit, setBedDeposit] = useState<string>("3000");
  const [savingBed, setSavingBed] = useState(false);

  // Add New Hostel Room Modal
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [roomNo, setRoomNo] = useState("");
  const [floor, setFloor] = useState("3rd Floor Residency");
  const [capacity, setCapacity] = useState("2");
  const [rent, setRent] = useState("6200");
  const [roomType, setRoomType] = useState("Double Crystal AC");
  const [amenities, setAmenities] = useState(
    "Split AC, Twin Study Desks, Attached Geyser Bath, 300 Mbps Wi-Fi"
  );

  const openBedModal = (bed: HostelBedItem) => {
    setActiveBed(bed);
    setBedStatus(bed.status);
    const stu = data.students.find((s) => s.id === bed.studentId);
    setBedStudentId(stu ? String(stu.id) : "");
    setBedFoodPlan(stu?.foodPlan || "Full Mess (3 Meals + Evening Tea)");
    setBedDeposit(String(stu?.securityDeposit || 3000));
  };

  const handleSaveBedAllotment = async () => {
    if (!activeBed) return;
    if (bedStatus === "Occupied" && !bedStudentId) {
      notify("Please select a student to allot this hostel bed.", "error");
      return;
    }

    try {
      setSavingBed(true);
      const res = await apiFetch("/api/hostel", {
        method: "POST",
        body: JSON.stringify({
          action: "allot_bed",
          bedId: activeBed.id,
          status: bedStatus,
          studentId: bedStatus === "Occupied" ? Number(bedStudentId) : null,
          foodPlan: bedFoodPlan,
          securityDeposit: Number(bedDeposit || 0),
        }),
      });
      if (res.ok) {
        await onRefresh();
        notify(
          `Hostel Bed ${activeBed.bedNo} updated to ${bedStatus}!`,
          "success"
        );
        setActiveBed(null);
      }
    } finally {
      setSavingBed(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomNo.trim() || !rent) {
      notify("Room number and monthly rent are required.", "error");
      return;
    }
    const res = await apiFetch("/api/hostel", {
      method: "POST",
      body: JSON.stringify({
        action: "create_room",
        roomNo,
        floor,
        capacity: Number(capacity),
        rent: Number(rent),
        type: roomType,
        amenities,
      }),
    });
    if (res.ok) {
      await onRefresh();
      setRoomNo("");
      setShowAddRoomModal(false);
      notify(
        `Hostel Room ${roomNo.toUpperCase()} created with ${capacity} beds!`,
        "success"
      );
    }
  };

  const handleDeleteRoom = async (roomId: number, label: string) => {
    const res = await apiFetch(`/api/hostel?roomId=${roomId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onRefresh();
      notify(`Deleted Hostel Room ${label}.`, "info");
    }
  };

  const hostelStudents = data.students.filter(
    (s) => s.hostelRoomId !== null || s.hostelBedId !== null
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-[#00838F] dark:text-cyan-300">
            EXECUTIVE SCHOLAR RESIDENCY & MESS
          </span>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Hostel Room Management, Visual Bed Allotment & Combined Billing
          </h2>
        </div>

        {role === "SUPER_ADMIN" && (
          <button
            onClick={() => setShowAddRoomModal(true)}
            className="water-ripple-btn crystal-hero-gradient text-white px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg"
          >
            <Plus className="w-4 h-4" /> + Add Hostel Room
          </button>
        )}
      </div>

      {/* Hostel KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="crystal-glass rounded-2xl p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Total Residency Rooms
          </div>
          <div className="text-2xl font-bold font-mono-code text-slate-900 dark:text-white mt-1">
            {data.hostelRooms.length} Suites
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Single, Double & Triple Sharing
          </div>
        </div>

        <div className="crystal-glass rounded-2xl p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Occupied Hostel Beds
          </div>
          <div className="text-2xl font-bold font-mono-code text-[#00838F] dark:text-cyan-300 mt-1">
            {data.stats.occupiedBeds} / {data.stats.totalBeds}
          </div>
          <div className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
            {data.stats.totalBeds - data.stats.occupiedBeds} Beds Available Now
          </div>
        </div>

        <div className="crystal-glass rounded-2xl p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Active Mess Subscribers
          </div>
          <div className="text-2xl font-bold font-mono-code text-[#00695C] dark:text-teal-300 mt-1">
            {
              hostelStudents.filter(
                (s) => s.foodPlan && s.foodPlan !== "None"
              ).length
            }{" "}
            Scholars
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Hygienic 3-Meal & Tea Service
          </div>
        </div>

        <div className="crystal-glass rounded-2xl p-5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Monthly Hostel Rent Roll
          </div>
          <div className="text-2xl font-bold font-mono-code text-slate-900 dark:text-white mt-1">
            ₹
            {hostelStudents
              .reduce((sum, s) => {
                const rm = data.hostelRooms.find(
                  (r) => r.id === s.hostelRoomId
                );
                return sum + (rm?.rent || 0);
              }, 0)
              .toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Billed jointly with Library Seat
          </div>
        </div>
      </div>

      {/* Visual Room & Bed Allotment Cards */}
      <div className="crystal-glass-elevated rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Visual Room & Bed Allotment Grid
            </h3>
            <p className="text-xs text-slate-500">
              Click any bed card inside a room to allot a resident scholar, configure their mess plan, or view roommate pairing.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-bold">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Available
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              Occupied
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Reserved
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              Maintenance
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.hostelRooms.map((room) => {
            const roomBeds = data.hostelBeds.filter(
              (b) => b.roomId === room.id
            );
            const roomOccupants = data.students.filter(
              (s) => s.hostelRoomId === room.id
            );

            return (
              <div
                key={room.id}
                className="p-5 rounded-3xl bg-white/80 dark:bg-slate-900/80 border border-cyan-500/25 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#00838F] dark:text-cyan-300">
                        {room.floor} • {room.type}
                      </span>
                      <h4 className="text-lg font-bold text-slate-900 dark:text-white font-mono-code">
                        Room {room.roomNo}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-3 py-1 rounded-full bg-[#00838F]/15 text-[#00695C] dark:text-cyan-300 text-xs font-mono-code font-bold">
                        ₹{room.rent.toLocaleString("en-IN")}/bed
                      </span>
                      {role === "SUPER_ADMIN" && data.hostelRooms.length > 1 && (
                        <button
                          onClick={() => handleDeleteRoom(room.id, room.roomNo)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                    {room.amenities}
                  </p>

                  {/* Bed Grid inside this Room */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                    {roomBeds.map((bed) => {
                      const resident = data.students.find(
                        (s) => s.id === bed.studentId
                      );
                      const bedColor =
                        bed.status === "Available"
                          ? "bg-emerald-500/12 border-emerald-500/40 text-emerald-950 dark:text-emerald-200"
                          : bed.status === "Occupied"
                          ? "bg-red-500/12 border-red-500/40 text-red-950 dark:text-red-200"
                          : bed.status === "Reserved"
                          ? "bg-amber-500/15 border-amber-500/40 text-amber-950 dark:text-amber-200"
                          : "bg-slate-400/20 border-slate-400/40 text-slate-700 dark:text-slate-300";

                      return (
                        <button
                          key={bed.id}
                          type="button"
                          onClick={() => openBedModal(bed)}
                          className={`p-3 rounded-2xl border text-left transition hover:scale-[1.02] ${bedColor}`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono-code font-bold text-xs">
                              {bed.bedNo}
                            </span>
                            <span className="text-[10px] font-bold uppercase">
                              {bed.status}
                            </span>
                          </div>
                          <div className="mt-1.5 text-xs font-bold truncate">
                            {resident ? resident.name : "Click to Allot"}
                          </div>
                          {resident && (
                            <div className="text-[10px] opacity-75 truncate">
                              {resident.regNo} • {resident.examTarget}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Roommate Pairing Info Footer */}
                <div className="pt-3 border-t border-cyan-500/15 flex items-center justify-between text-xs">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#00838F]" />
                    {roomOccupants.length > 1
                      ? `Roommates: ${roomOccupants
                          .map((o) => o.name.split(" ")[0])
                          .join(" & ")}`
                      : roomOccupants.length === 1
                      ? `Resident: ${roomOccupants[0].name}`
                      : "All Beds Open"}
                  </span>
                  <span className="font-mono-code font-bold text-slate-700 dark:text-slate-300">
                    {roomOccupants.length}/{room.capacity}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Combined Library + Hostel Resident Directory Table */}
      <div className="crystal-glass-elevated rounded-3xl p-6">
        <div className="mb-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Hostel Resident Scholars & Combined Library + Hostel Billing Profile
          </h3>
          <p className="text-xs text-slate-500">
            Unified view of each resident&apos;s Hostel Bed, Roommate, Food Plan, Security Deposit, Library Seat, and Combined Monthly Fee.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-cyan-500/20 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-3">Resident Scholar</th>
                <th className="py-3.5 px-3">Room & Bed</th>
                <th className="py-3.5 px-3">Roommate(s)</th>
                <th className="py-3.5 px-3">Food Plan & Deposit</th>
                <th className="py-3.5 px-3">Library Seat & Shift</th>
                <th className="py-3.5 px-3 text-right">
                  Combined Monthly Bill
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/10 text-xs">
              {hostelStudents.map((stu) => {
                const room = data.hostelRooms.find(
                  (r) => r.id === stu.hostelRoomId
                );
                const bed = data.hostelBeds.find(
                  (b) => b.id === stu.hostelBedId
                );
                const seat = data.seats.find((se) => se.id === stu.seatId);
                const shift = data.shifts.find((sh) => sh.id === stu.shiftId);
                const roommates = data.students.filter(
                  (other) =>
                    other.hostelRoomId === stu.hostelRoomId &&
                    other.id !== stu.id
                );

                const libFee = shift?.price || 1950;
                const hostelFee = room?.rent || 6200;
                const combinedTotal = libFee + hostelFee;

                return (
                  <tr
                    key={stu.id}
                    className="hover:bg-white/40 dark:hover:bg-slate-800/40 transition"
                  >
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={stu.photoUrl}
                          alt={stu.name}
                          className="w-9 h-9 rounded-xl object-cover border border-[#00838F]"
                        />
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {stu.name}
                          </div>
                          <div className="text-[11px] font-mono-code text-[#00838F] dark:text-cyan-300">
                            {stu.regNo} • Joined {stu.joinDate}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-mono-code font-bold text-slate-900 dark:text-white">
                        {bed?.bedNo || room?.roomNo}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {room?.type}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      {roommates.length > 0 ? (
                        roommates.map((rm) => (
                          <div
                            key={rm.id}
                            className="font-medium text-slate-800 dark:text-slate-200"
                          >
                            {rm.name} ({rm.examTarget})
                          </div>
                        ))
                      ) : (
                        <span className="text-slate-400">
                          Single Private Occupancy
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {stu.foodPlan || "Standard Mess"}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-code">
                        Deposit: ₹
                        {(stu.securityDeposit || 0).toLocaleString("en-IN")}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-bold text-[#00838F] dark:text-cyan-300 font-mono-code">
                        Seat {seat?.seatNumber || "A1"}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {shift?.name || "Full Day"}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <div className="font-mono-code font-bold text-sm text-[#00695C] dark:text-teal-300">
                        ₹{combinedTotal.toLocaleString("en-IN")}/mo
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Lib ₹{libFee} + Hostel ₹{hostelFee}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bed Allotment Modal */}
      <AnimatePresence>
        {activeBed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-mono-code font-bold text-[#00838F]">
                    HOSTEL BED ALLOTMENT
                  </span>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    Configure Bed {activeBed.bedNo}
                  </h3>
                </div>
                <button
                  onClick={() => setActiveBed(null)}
                  className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Bed Status
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {["Available", "Occupied", "Reserved", "Maintenance"].map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setBedStatus(st)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition ${
                          bedStatus === st
                            ? "bg-[#00838F] text-white border-transparent"
                            : "bg-white/80 dark:bg-slate-800 border-cyan-500/20"
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </div>

              {bedStatus === "Occupied" && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Assign to Scholar *
                    </label>
                    <select
                      value={bedStudentId}
                      onChange={(e) => setBedStudentId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                    >
                      <option value="">-- Select Scholar --</option>
                      {data.students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.regNo})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Food / Mess Plan
                    </label>
                    <select
                      value={bedFoodPlan}
                      onChange={(e) => setBedFoodPlan(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                    >
                      <option value="Full Mess (3 Meals + Evening Tea)">
                        Full Mess (3 Meals + Evening Tea)
                      </option>
                      <option value="Breakfast + Dinner Plan">
                        Breakfast + Dinner Plan
                      </option>
                      <option value="None">Room Only (No Mess)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Security Deposit (INR)
                    </label>
                    <input
                      type="number"
                      value={bedDeposit}
                      onChange={(e) => setBedDeposit(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveBed(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingBed}
                  onClick={handleSaveBedAllotment}
                  className="crystal-hero-gradient text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {savingBed ? "Saving..." : "Save Bed Allotment"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Hostel Room Modal */}
      <AnimatePresence>
        {showAddRoomModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleCreateRoom}
              className="crystal-glass-elevated rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Add New Hostel Suite / Room
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddRoomModal(false)}
                  className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Room Number *
                  </label>
                  <input
                    type="text"
                    value={roomNo}
                    onChange={(e) => setRoomNo(e.target.value)}
                    placeholder="e.g., CR-302"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Floor
                  </label>
                  <input
                    type="text"
                    value={floor}
                    onChange={(e) => setFloor(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Room Type
                  </label>
                  <select
                    value={roomType}
                    onChange={(e) => {
                      setRoomType(e.target.value);
                      if (e.target.value.includes("Single")) setCapacity("1");
                      if (e.target.value.includes("Double")) setCapacity("2");
                      if (e.target.value.includes("Triple")) setCapacity("3");
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                  >
                    <option value="Single Executive AC">
                      Single Executive AC
                    </option>
                    <option value="Double Crystal AC">Double Crystal AC</option>
                    <option value="Triple Scholar Suite">
                      Triple Scholar Suite
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    Rent per Bed (INR) *
                  </label>
                  <input
                    type="number"
                    value={rent}
                    onChange={(e) => setRent(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm font-mono-code"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Suite Amenities
                </label>
                <input
                  type="text"
                  value={amenities}
                  onChange={(e) => setAmenities(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-cyan-500/30 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddRoomModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="crystal-hero-gradient text-white px-5 py-2 rounded-xl text-xs font-bold"
                >
                  Create Room & Beds
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
