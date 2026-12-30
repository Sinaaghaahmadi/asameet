import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { ApiError } from "@/lib/server/api";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function asciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)));
}

export function normalizeEmail(raw: string): string {
  return asciiDigits(raw).trim().toLowerCase();
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function normalizeOtpCode(raw: string): string {
  return asciiDigits(raw).replace(/\s+/g, "");
}

/** Prefer AUTH_TOKEN_SECRET; derive from DATABASE_URL only when the explicit secret is unset. */
export function authTokenSecret(): string {
  const explicit = process.env.AUTH_TOKEN_SECRET?.trim();
  if (explicit) return explicit;
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new ApiError("pilot_unavailable", 503);
  return createHash("sha256")
    .update(`asatalk-pilot-auth:${databaseUrl}`)
    .digest("hex");
}

export function hmacHex(value: string): string {
  return createHmac("sha256", authTokenSecret()).update(value).digest("hex");
}

export function hashOtp(email: string, code: string): string {
  return hmacHex(`otp:${email}:${code}`);
}

export function hashMagicToken(token: string): string {
  return hmacHex(`magic:${token}`);
}

export function hashSessionToken(token: string): string {
  return hmacHex(`session:${token}`);
}

export function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function generateMagicToken(): string {
  return randomBytes(32).toString("base64url");
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("hex");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
