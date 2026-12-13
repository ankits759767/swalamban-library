const rateLimitStore = new Map<
  string,
  { count: number; windowStart: number }
>();

export function validateUpiId(upiId: string): {
  valid: boolean;
  error?: string;
} {
  if (!upiId || typeof upiId !== "string") {
    return { valid: false, error: "UPI ID is required." };
  }
  const trimmed = upiId.trim();
  if (trimmed === "set-your-upi@bank") return { valid: false, error: "Configure the academy’s real UPI ID before accepting payments." };
  const upiRegex = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
  if (!upiRegex.test(trimmed)) {
    return {
      valid: false,
      error:
        "Invalid UPI ID format. Expected format like yourname@bank, library@ybl, or 9876543210@paytm.",
    };
  }
  return { valid: true };
}

export function validatePaymentAmount(amount: number): {
  valid: boolean;
  error?: string;
} {
  if (typeof amount !== "number" || Number.isNaN(amount)) {
    return { valid: false, error: "Amount must be a valid number." };
  }
  if (amount <= 0) {
    return { valid: false, error: "Amount must be greater than ₹0." };
  }
  if (amount > 50000) {
    return {
      valid: false,
      error: "Amount cannot exceed ₹50,000 per UPI QR invoice.",
    };
  }
  return { valid: true };
}

export function checkQrRateLimit(adminIdentifier: string): {
  allowed: boolean;
  remaining: number;
  resetInSec: number;
} {
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute
  const maxPerMinute = 10;

  const entry = rateLimitStore.get(adminIdentifier);
  if (!entry || now - entry.windowStart >= windowMs) {
    rateLimitStore.set(adminIdentifier, { count: 1, windowStart: now });
    return {
      allowed: true,
      remaining: maxPerMinute - 1,
      resetInSec: 60,
    };
  }

  if (entry.count >= maxPerMinute) {
    const resetInSec = Math.ceil((windowMs - (now - entry.windowStart)) / 1000);
    return {
      allowed: false,
      remaining: 0,
      resetInSec,
    };
  }

  entry.count += 1;
  rateLimitStore.set(adminIdentifier, entry);
  return {
    allowed: true,
    remaining: maxPerMinute - entry.count,
    resetInSec: Math.ceil((windowMs - (now - entry.windowStart)) / 1000),
  };
}
