"use client";

import { useEffect, useRef, useState } from "react";
import { BrowserQRCodeReader } from "@zxing/browser";

export default function AttendanceScanner({ onScan }: { onScan: (regNo: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!active || !video.current) return;
    const reader = new BrowserQRCodeReader();
    let controls: { stop: () => void } | undefined;
    let cancelled = false;
    reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current, (result) => {
      if (!result || cancelled) return;
      try {
        const text = result.getText();
        let regNo = text.trim();
        if (text.startsWith("{")) regNo = String(JSON.parse(text).regNo || JSON.parse(text).registrationNo || "");
        else if (text.includes("|")) regNo = text.split("|").find((part) => /^(SPA|LIB)\d{4}-\d+$/i.test(part)) || "";
        if (!regNo) { setError("This QR does not contain a registration number."); return; }
        controls?.stop(); setActive(false); onScan(regNo);
      } catch { setError("Could not read the QR. Try manual entry."); }
    }).then((value) => { controls = value; if (cancelled) value.stop(); }).catch(() => { if (!cancelled) { setError("Camera unavailable or permission denied. Use manual registration entry."); setActive(false); } });
    return () => { cancelled = true; controls?.stop(); };
  }, [active, onScan]);
  return <div className="space-y-2"><button type="button" className="px-4 py-2 rounded-xl bg-[#4B5320] text-white text-xs font-bold" onClick={() => { setError(""); setActive(!active); }}>{active ? "Stop camera" : "Scan with camera"}</button>{active && <video ref={video} muted playsInline className="w-full max-h-64 rounded-xl bg-black" aria-label="QR scanner camera preview" />}{error && <p role="alert" className="text-xs text-red-700">{error}</p>}<p className="text-[11px] text-slate-500">Camera scanning requires HTTPS and permission. Manual registration entry is always available.</p></div>;
}
