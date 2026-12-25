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

/** Trust forwarding headers only behind Vercel or an explicit reverse proxy. */
export function clientIpFromHeaders(headers: Headers): string {
  const trustProxy = process.env.VERCEL === "1" || process.env.ASA_TRUST_PROXY === "1";
  if (!trustProxy) return "direct";
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0].trim();
  return (forwarded || headers.get("x-real-ip") || "unknown").slice(0, 64);
}

export function clientKeyFromHeaders(headers: Headers): string {
  return clientIpFromHeaders(headers);
}
