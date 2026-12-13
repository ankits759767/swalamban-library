import PaymentQrPreview from "@/components/payment/PaymentQrPreview";
import type { AppStateData } from "@/types/crystal";

/** Read-only landing view for newly registered (VIEWER) accounts. */
export default function ViewerHome({ data }: { data: AppStateData }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Library Overview</h1>
        <p className="text-xs text-slate-500">
          Your account has read-only access. Ask the library admin if you need more.
        </p>
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        {[
          ["Seats available", data.stats.availableSeats],
          ["Seats occupied", data.stats.occupiedSeats],
          ["Hostel beds free", data.stats.totalBeds - data.stats.occupiedBeds],
        ].map(([label, value]) => (
          <div key={label} className="crystal-glass-elevated rounded-3xl p-5">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="text-2xl font-bold">{value}</div>
          </div>
        ))}
      </div>
      <div className="crystal-glass-elevated rounded-3xl p-5 space-y-2 text-xs">
        <h2 className="text-base font-bold">Shifts & monthly fees</h2>
        {data.shifts.map((s) => (
          <div key={s.id} className="flex justify-between gap-3">
            <span>
              {s.name} ({s.startTime} – {s.endTime})
            </span>
            <span className="font-bold">₹{s.price.toLocaleString("en-IN")}</span>
          </div>
        ))}
      </div>
      <PaymentQrPreview />
    </div>
  );
}
