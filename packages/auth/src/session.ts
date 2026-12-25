import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { ApiError } from "@asa/db";

export const SESSION_COOKIE = "asameet_session";
/** Multi-account: every signed-in token, "|"-separated, httpOnly. */
export const ACCOUNTS_COOKIE = "asameet_accounts";
export const MAX_ACCOUNTS = 5;
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export async function sessionToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? null;
}

export async function requireToken(): Promise<string> {
  const token = await sessionToken();
  if (!token) throw new ApiError("unauthorized", 401);
  return token;
}

export function assertSameOrigin(req: NextRequest): void {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (host && new URL(origin).host !== host) throw new ApiError("forbidden", 403);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError("forbidden", 403);
  }
}

function cookieSecure(): boolean {
  return process.env.NODE_ENV === "production" && process.env.ASAMEET_INSECURE_COOKIE !== "1";
}

export function attachSession(res: NextResponse, token: string): NextResponse {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}

export function clearSession(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}

export async function accountTokens(): Promise<string[]> {
  const jar = await cookies();
  const raw = jar.get(ACCOUNTS_COOKIE)?.value ?? "";
  const current = jar.get(SESSION_COOKIE)?.value;
  const list = raw.split("|").filter((t) => /^[a-f0-9]{64}$/.test(t));
  if (current && !list.includes(current)) list.unshift(current);
  return Array.from(new Set(list)).slice(0, MAX_ACCOUNTS);
}

export function attachAccounts(res: NextResponse, tokens: string[]): NextResponse {
  const value = tokens.slice(0, MAX_ACCOUNTS).join("|");
  res.cookies.set(ACCOUNTS_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    path: "/",
    maxAge: value ? SESSION_MAX_AGE : 0,
  });
  return res;
}

export function userAgentOf(req: NextRequest): string {
  return (req.headers.get("user-agent") ?? "").slice(0, 200);
}

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof ApiError) {
    return NextResponse.json({ error: e.code }, { status: e.status });
  }
  console.error("api route failure:", e);
  return NextResponse.json({ error: "server_error" }, { status: 500 });
}
