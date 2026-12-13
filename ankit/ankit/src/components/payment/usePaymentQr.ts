"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { apiFetch } from "@/lib/apiClient";
import type { PaymentQrSettings } from "@/types/crystal";

/** Generic UPI deep link with no amount: the payer types it in. */
export function upiLink(upiId: string, displayName: string): string {
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(displayName)}&cu=INR`;
}

export function useQrImage(upiId: string, displayName: string, uploaded: string): string {
  const [generated, setGenerated] = useState("");
  useEffect(() => {
    let live = true;
    if (!uploaded && upiId.includes("@")) {
      void QRCode.toDataURL(upiLink(upiId, displayName), { width: 360, margin: 2 }).then(
        (url) => live && setGenerated(url)
      );
    }
    return () => {
      live = false;
    };
  }, [upiId, displayName, uploaded]);
  return uploaded || (upiId.includes("@") ? generated : "");
}

export function usePaymentQr() {
  const [qr, setQr] = useState<PaymentQrSettings | null>(null);
  const [displayName, setDisplayName] = useState("Library");
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(
    () =>
      apiFetch("/api/payment/qr", { cache: "no-store" }).then(async (res) => {
        if (res.ok) {
          const json = (await res.json()) as { qr: PaymentQrSettings | null; displayName: string };
          setQr(json.qr);
          setDisplayName(json.displayName);
        }
        setLoaded(true);
      }),
    []
  );

  useEffect(() => {
    void reload();
  }, [reload]);

  return { qr, displayName, loaded, reload };
}
