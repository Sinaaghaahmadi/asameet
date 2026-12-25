const USERNAME_RE = /^[a-z0-9_]{3,32}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export type LoginIdentifier =
  | { kind: "username"; value: string }
  | { kind: "email"; value: string };

/** Normalize a username or email typed at the P0 password form. */
export function parseLoginIdentifier(raw: string): LoginIdentifier | null {
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (value.includes("@")) {
    return EMAIL_RE.test(value) ? { kind: "email", value } : null;
  }
  return USERNAME_RE.test(value) ? { kind: "username", value } : null;
}

export function isStrongPassword(password: string): boolean {
  return password.length >= 8 && password.length <= 128;
}

export function clientKeyFromHeaders(headers: Headers): string {
  const ip =
    headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    headers.get("x-real-ip") ||
    "unknown";
  return ip.slice(0, 64);
}
