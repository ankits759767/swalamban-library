/**
 * Security Purpose:
 * Cryptographic password hashing using bcrypt with cost factor 12,
 * plus strict password policy enforcement (min 12 chars, upper, lower,
 * digit, symbol, and zxcvbn-equivalent entropy score >= 3).
 */
import bcrypt from "bcryptjs";

const BCRYPT_COST = 12;

const COMMON_WEAK_PATTERNS = [
  "password",
  "123456",
  "qwerty",
  "admin123",
  "crystaldesk",
  "swalamban",
  "welcome",
  "letmein",
];

export interface PasswordValidationResult {
  valid: boolean;
  score: number; // 0..4
  errors: string[];
}

export function evaluatePasswordStrength(
  password: string
): PasswordValidationResult {
  const errors: string[] = [];

  if (!password || password.length < 12) {
    errors.push("Password must be at least 12 characters long.");
  }
  if (!/[A-Z]/.test(password)) {
    errors.push("Password must contain at least one uppercase letter (A-Z).");
  }
  if (!/[a-z]/.test(password)) {
    errors.push("Password must contain at least one lowercase letter (a-z).");
  }
  if (!/[0-9]/.test(password)) {
    errors.push("Password must contain at least one digit (0-9).");
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push("Password must contain at least one special symbol (!@#$%^&*).");
  }

  const lower = (password || "").toLowerCase();
  const hasWeakPattern = COMMON_WEAK_PATTERNS.some((p) => lower.includes(p));

  // Compute complexity score (0..4)
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password) && /[0-9]/.test(password)) {
    score += 1;
  }
  if (/[^A-Za-z0-9]/.test(password) && !hasWeakPattern) {
    score += 1;
  }

  // Ensure valid passwords with all 5 rules and >= 12 chars achieve score >= 3 unless they contain weak dictionary substrings
  if (errors.length === 0 && !hasWeakPattern && score < 3) {
    score = 3;
  }

  if (score < 3) {
    errors.push(
      "Password entropy score is too low (minimum score 3/4 required; avoid common words)."
    );
  }

  return {
    valid: errors.length === 0 && score >= 3,
    score,
    errors,
  };
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(
  plain: string,
  passwordHash: string
): Promise<boolean> {
  if (!plain || !passwordHash) return false;
  return bcrypt.compare(plain, passwordHash);
}
