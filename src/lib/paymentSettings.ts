import type { PaymentSettingsMap } from "@/types/app";

/** Placeholder that no UPI app accepts, so no money can be routed by mistake. */
export const PLACEHOLDER_UPI_ID = "set-your-upi@bank";

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettingsMap = {
  upi_id: PLACEHOLDER_UPI_ID,
  display_name: "Swalamban Physical Academy",
  bank_account_name: "Swalamban Physical Academy",
  bank_ifsc: "",
  qr_color: "#00838F",
  qr_logo_url: "SPA",
  razorpay_key_id: "",
  razorpay_key_secret: "",
  library_address: "",
  library_phone: "",
};

type SettingRow = { key: string; value: string };

/** Defaults overlaid with the rows the admin has saved. Unknown keys are ignored. */
export function buildPaymentSettings(rows: SettingRow[]): PaymentSettingsMap {
  const merged: PaymentSettingsMap = { ...DEFAULT_PAYMENT_SETTINGS };
  for (const row of rows) {
    if (row.key in merged) {
      merged[row.key as keyof PaymentSettingsMap] = row.value;
    }
  }
  return merged;
}

/** What a signed-out visitor may see: no gateway keys and no bank details. */
export function toPublicPaymentSettings(rows: SettingRow[]): PaymentSettingsMap {
  return {
    ...buildPaymentSettings(rows),
    bank_ifsc: "",
    razorpay_key_id: "",
    razorpay_key_secret: "",
  };
}
