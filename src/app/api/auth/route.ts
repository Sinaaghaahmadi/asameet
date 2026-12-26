import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  accountTokens,
  assertSameOrigin,
  attachAccounts,
  attachSession,
  clearSession,
  errorResponse,
  rpc,
  sessionToken,
} from "@/lib/server/api";
import { neonConfigured } from "@/lib/server/neon";
import { lookupNeonSession, revokeNeonSession } from "@/lib/server/pilot-auth";
import type { User } from "@/lib/types";

// The pilot only provisions accounts through invited OTP identifiers.
export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    throw new ApiError("invite_required", 403);
  } catch (e) {
    return errorResponse(e);
  }
}

/** Who am I — validates the cookie session; also returns settings. */
export async function GET() {
  try {
    const token = await sessionToken();
    if (!token) {
      return NextResponse.json({ user: null, settings: {} });
    }
    if (neonConfigured()) {
      const neonUser = await lookupNeonSession(token);
      if (!neonUser) return NextResponse.json({ user: null, settings: {} });
      if (neonUser) {
        return NextResponse.json({ user: neonUser, settings: {} });
      }
    }
    const data = await rpc<{ user: User; settings: Record<string, unknown> }>(
      "api_me",
      { p_token: token },
    );
    return NextResponse.json(data);
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * Logout. `?keep=1` (Asatalk) signs out only the current account and switches
 * to the next stored one; without it every account on this browser is revoked.
 */
export async function DELETE(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const token = await sessionToken();
    const keep = req.nextUrl.searchParams.get("keep") === "1";
    const tokens = await accountTokens();
    if (token) {
      await revokeNeonSession(token).catch(() => undefined);
      await rpc("api_logout", { p_token: token }).catch(() => undefined);
    }
    const rest = tokens.filter((t) => t !== token);
    if (!keep) {
      for (const t of rest)
        await rpc("api_logout", { p_token: t }).catch(() => undefined);
      return attachAccounts(
        clearSession(NextResponse.json({ user: null })),
        [],
      );
    }
    for (const next of rest) {
      const who = await rpc<{ user: User }>("api_me", { p_token: next }).catch(
        () => null,
      );
      if (who) {
        const res = attachSession(NextResponse.json({ user: who.user }), next);
        return attachAccounts(res, rest);
      }
    }
    return attachAccounts(clearSession(NextResponse.json({ user: null })), []);
  } catch (e) {
    return errorResponse(e);
  }
}
