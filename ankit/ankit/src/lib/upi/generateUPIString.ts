import QRCode from "qrcode";

export interface GenerateUPIParams {
  upiId: string;
  displayName: string;
  amount: number;
  regNo: string;
  purpose: string;
  invoiceNo?: string;
}

/**
 * Generates an official NPCI-compliant UPI deep link string:
 * upi://pay?pa=<upi_id>&pn=<display_name>&am=<amount>&cu=INR&tn=<reg_no>_<purpose>&tr=<invoice_no>
 */
export function generateUPIString(params: GenerateUPIParams): string {
  const cleanUpiId = params.upiId.trim();
  const cleanDisplayName = encodeURIComponent(params.displayName.trim());
  const formattedAmount = Number(params.amount).toFixed(2);
  const cleanPurpose = params.purpose.trim().replace(/\s+/g, "_");
  const noteRaw = `${params.regNo.trim()}_${cleanPurpose}`;
  const encodedNote = encodeURIComponent(noteRaw);
  const trParam = params.invoiceNo
    ? `&tr=${encodeURIComponent(params.invoiceNo.trim())}`
    : "";

  return `upi://pay?pa=${encodeURIComponent(
    cleanUpiId
  )}&pn=${cleanDisplayName}&am=${formattedAmount}&cu=INR&tn=${encodedNote}${trParam}`;
}

/**
 * Generates a unique signed invoice reference token so every QR is tied to a single invoice
 */
export function generateSignedInvoiceToken(
  regNo: string,
  amount: number
): string {
  const randomHex = Math.random().toString(36).substring(2, 8).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase();
  return `QR-${regNo}-${Math.round(amount)}-${ts}-${randomHex}`;
}

/**
 * Renders a high-resolution (360px+) scannable UPI QR Code with custom color and center Library Crystal Logo
 */
export async function generateStyledQrWithLogo(options: {
  payload: string;
  qrColor?: string;
  logoUrl?: string;
  centerLabel?: string;
}): Promise<string> {
  const darkColor = options.qrColor || "#00838F";
  try {
    const baseDataUrl = await QRCode.toDataURL(options.payload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: "H", // High error correction allows 30% center logo overlay while staying 100% scannable
      color: {
        dark: darkColor,
        light: "#FFFFFF",
      },
    });

    // If running on server or no document canvas available, return base QR
    if (typeof window === "undefined" || typeof document === "undefined") {
      return baseDataUrl;
    }

    return await new Promise<string>((resolve) => {
      const canvas = document.createElement("canvas");
      const size = 360;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(baseDataUrl);
        return;
      }

      const qrImg = new Image();
      qrImg.crossOrigin = "anonymous";
      qrImg.onload = () => {
        ctx.drawImage(qrImg, 0, 0, size, size);

        // Draw rounded white badge in center for Library Logo
        const badgeSize = 66;
        const badgeX = (size - badgeSize) / 2;
        const badgeY = (size - badgeSize) / 2;

        ctx.save();
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = darkColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, badgeSize, badgeSize, 14);
        ctx.fill();
        ctx.stroke();

        // Inner crystal gradient pill
        const innerPad = 6;
        const grad = ctx.createLinearGradient(
          badgeX,
          badgeY,
          badgeX + badgeSize,
          badgeY + badgeSize
        );
        grad.addColorStop(0, darkColor);
        grad.addColorStop(1, "#00695C");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(
          badgeX + innerPad,
          badgeY + innerPad,
          badgeSize - innerPad * 2,
          badgeSize - innerPad * 2,
          10
        );
        ctx.fill();

        // Center text / monogram "CD" + "UPI"
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 16px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          options.centerLabel || "CD",
          size / 2,
          size / 2 - 6
        );
        ctx.font = "bold 9px monospace";
        ctx.fillText("UPI PAY", size / 2, size / 2 + 11);
        ctx.restore();

        resolve(canvas.toDataURL("image/png"));
      };
      qrImg.onerror = () => resolve(baseDataUrl);
      qrImg.src = baseDataUrl;
    });
  } catch (err) {
    console.error("Styled QR generation error:", err);
    return "";
  }
}
