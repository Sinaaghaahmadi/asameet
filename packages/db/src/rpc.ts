import { ApiError, ERROR_STATUS } from "./errors";

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Resolve the shared Supabase project from env. No defaults are baked into
 * the repository — operators must set the free-tier project URL and anon key.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const url =
    process.env.ASA_SUPABASE_URL ||
    process.env.ASAMEET_SUPABASE_URL ||
    process.env.ASATALK_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    "";
  const anonKey =
    process.env.ASA_SUPABASE_ANON_KEY ||
    process.env.ASAMEET_SUPABASE_ANON_KEY ||
    process.env.ASATALK_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  if (!url || !anonKey) {
    throw new ApiError("db_unconfigured", 503);
  }
  return { url: url.replace(/\/$/, ""), anonKey };
}

/** Call a database RPC; throws ApiError with a stable code on failure. */
export async function rpc<T>(fn: string, params: Record<string, unknown>): Promise<T> {
  const { url, anonKey } = getSupabaseConfig();
  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(params),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("upstream_unreachable", 502);
  }
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "message" in data
        ? String((data as { message: unknown }).message)
        : "server_error";
    const code = message in ERROR_STATUS ? message : "server_error";
    throw new ApiError(code, ERROR_STATUS[code] ?? 500);
  }
  if (data && typeof data === "object" && "error" in data) {
    const code = String((data as { error: unknown }).error);
    throw new ApiError(code, ERROR_STATUS[code] ?? 400);
  }
  return data as T;
}
