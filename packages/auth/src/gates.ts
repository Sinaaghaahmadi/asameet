/** Public API paths that may run without a session cookie. */
export function isPublicApiPath(pathname: string, method: string): boolean {
  if (pathname === "/api/auth" && (method === "POST" || method === "DELETE")) return true;
  if (pathname === "/api/auth/otp" && method === "POST") return true;
  if (pathname === "/api/auth/qr" && (method === "POST" || method === "GET")) return true;
  return false;
}

export function hasSessionCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  return /(?:^|;\s*)asameet_session=[a-f0-9]{64}(?:;|$)/.test(cookieHeader);
}

export function isProtectedPage(pathname: string): boolean {
  return pathname === "/meet" || pathname.startsWith("/meet/");
}
