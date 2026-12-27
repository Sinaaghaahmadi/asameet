const AUTH_ERRORS = new Set([
  "invalid_credentials",
  "username_taken",
  "invalid_username",
  "weak_password",
  "invalid_display_name",
  "too_many_attempts",
  "suspended",
]);

export function authErrorKey(code: string | undefined, status: number, mode: "login" | "signup"): string {
  if (code && AUTH_ERRORS.has(code)) return `login.errors.${code}`;
  if (code === "too_many_accounts") return "talk.errors.too_many_accounts";
  if (status === 429) return "login.errors.too_many_attempts";
  if (mode === "login" && status === 401) return "login.errors.invalid_credentials";
  return "login.errors.server_error";
}
