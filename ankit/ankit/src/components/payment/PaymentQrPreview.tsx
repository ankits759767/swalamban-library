"use client";

import { usePaymentQr, useQrImage } from "@/components/payment/usePaymentQr";

export default function PaymentQrPreview() {
  const { qr, displayName, loaded } = usePaymentQr();
  const image = useQrImage(qr?.upiId ?? "", displayName, qr?.qrImage ?? "");

  if (!loaded) return null;
  return (
    <div className="crystal-glass-elevated rounded-3xl p-5 flex flex-wrap items-center gap-5">
      {image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="Scan to pay" className="w-40 h-40 rounded-2xl bg-white p-2 object-contain" />
      )}
      <div className="text-xs space-y-1">
        <div className="text-base font-bold text-slate-900 dark:text-white">Scan to Pay</div>
        {qr ? (
          <>
            <div>Payee: {displayName}</div>
            <div className="font-mono-code font-bold">UPI: {qr.upiId}</div>
            {qr.phonepeNumber && <div>PhonePe: {qr.phonepeNumber}</div>}
            {qr.paytmNumber && <div>Paytm: {qr.paytmNumber}</div>}
          </>
        ) : (
          <div className="text-slate-500">The library has not set up its payment QR yet.</div>
        )}
      </div>
    </div>
  );
}
