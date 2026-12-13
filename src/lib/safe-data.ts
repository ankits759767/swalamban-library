export function maskIdProof(value: string | null | undefined): string {
  if (!value) return "REDACTED";
  const digits = value.replace(/\D/g, "");
  return digits.length >= 4 ? `REDACTED-XXXX-${digits.slice(-4)}` : "REDACTED";
}

export function publicStudent<T extends { idProofUrl: string }>(student: T, role: string): T {
  return role === "SUPER_ADMIN" ? student : { ...student, idProofUrl: maskIdProof(student.idProofUrl) };
}

export function cleanPhoto(value?: string): string {
  if (!value) return "/avatar-placeholder.svg";
  if (value === "/avatar-placeholder.svg") return value;
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length > 420_000) {
    throw new Error("Photo must be a PNG or JPEG under 300 KB.");
  }
  return value;
}

export function validateUtr(mode: string, utr: string | undefined): string | null {
  const clean = (utr || "").trim();
  if (mode === "Cash") return clean || null;
  if (mode === "UPI" || mode === "UPI QR" || mode === "PhonePe") {
    if (!/^\d{12}$/.test(clean)) throw new Error("Enter the actual 12-digit UPI transaction reference (UTR). Do not invent a reference.");
  } else if (mode === "Card" || mode === "Bank") {
    if (clean.length < 4) throw new Error("Enter the actual bank/card transaction reference.");
  }
  return clean || null;
}
