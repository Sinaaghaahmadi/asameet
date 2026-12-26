import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  accountTokens,
  assertSameOrigin,
  attachAccounts,
  attachSession,
  errorResponse,
  rpc,
  userAgentOf,
  MAX_ACCOUNTS,
} from "@/lib/server/api";
import type { User } from "@/lib/types";

// Only invited identifiers can request or verify a code.
function clientKey(req: NextRequest): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

function normalize(raw: string): string {
  const v = raw
    .trim()
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  if (v.includes("@")) return v.toLowerCase();
  let digits = v.replace(/[\s()-]/g, "");
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (/^0\d{10}$/.test(digits)) digits = `+98${digits.slice(1)}`; // Iranian local format
  if (!digits.startsWith("+") && /^\d{10,15}$/.test(digits))
    digits = `+${digits}`;
  return digits;
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const body = (await req.json().catch(() => null)) as {
      identifier?: string;
      code?: string;
      displayName?: string;
    } | null;
    if (typeof body?.identifier !== "string" || !body.identifier.trim() ||
        (body.code !== undefined && (typeof body.code !== "string" || !/^\d{6}$/.test(body.code)))) throw new ApiError("bad_request", 400);
    const identifier = normalize(body.identifier);

    const invited = (process.env.ASATALK_PILOT_INVITES ?? "")
      .split(",").map(normalize).filter(Boolean);
    if (!invited.length || !process.env.ASATALK_SUPABASE_URL?.trim() ||
        !process.env.ASATALK_SUPABASE_ANON_KEY?.trim()) {
      throw new ApiError("delivery_unavailable", 503);
    }
    if (!invited.includes(identifier)) throw new ApiError("invite_required", 403);
    if (!body.code) {
      const webhook = process.env.ASATALK_OTP_WEBHOOK_URL;
      if (!webhook || !URL.canParse(webhook)) throw new ApiError("delivery_unavailable", 503);
      const endpoint = new URL(webhook);
      if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password)
        throw new ApiError("delivery_unavailable", 503);
      const data = await rpc<{
        kind: "phone" | "email";
        code: string;
        ttl: number;
        known: boolean;
      }>("api_otp_request", {
        p_identifier: identifier,
        p_client: clientKey(req),
      });
      const res = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: {
          "Content-Type": "application/json",
          ...(process.env.ASATALK_OTP_WEBHOOK_TOKEN
            ? { Authorization: `Bearer ${process.env.ASATALK_OTP_WEBHOOK_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ identifier, kind: data.kind, code: data.code }),
      }).catch(() => null);
      if (!res?.ok) throw new ApiError("delivery_unavailable", 503);
      return NextResponse.json({
        kind: data.kind,
        known: data.known,
        ttl: data.ttl,
        identifier,
      });
    }

    const data = await rpc<{ user: User; token: string; isNew: boolean }>(
      "api_otp_verify",
      {
        p_identifier: identifier,
        p_code: body.code,
        p_display_name: body.displayName ?? null,
        p_user_agent: userAgentOf(req),
      },
    );
    const existing = await accountTokens();
    const others: string[] = [];
    for (const t of existing) {
      if (t === data.token) continue;
      const who = await rpc<{ user: User }>("api_me", { p_token: t }).catch(
        () => null,
      );
      if (who && who.user.id !== data.user.id) others.push(t);
    }
    if (others.length >= MAX_ACCOUNTS)
      throw new ApiError("too_many_accounts", 409);
    const res = attachSession(
      NextResponse.json({ user: data.user, isNew: data.isNew }),
      data.token,
    );
    return attachAccounts(res, [data.token, ...others]);
  } catch (e) {
    return errorResponse(e);
  }
}
