import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  accountTokens,
  assertSameOrigin,
  attachAccounts,
  attachSession,
  errorResponse,
} from "@/lib/server/api";
import { verifyEmailOtp } from "@/lib/server/pilot-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const body = (await req.json().catch(() => null)) as {
      email?: string;
      code?: string;
      deviceType?: string;
    } | null;
    if (typeof body?.email !== "string" || typeof body?.code !== "string") {
      throw new ApiError("bad_request", 400);
    }
    const data = await verifyEmailOtp(
      req,
      body.email,
      body.code,
      body.deviceType,
    );
    const existing = await accountTokens();
    const others = existing.filter((token) => token !== data.token);
    const res = attachSession(
      NextResponse.json({ user: data.user, isNew: data.isNew }),
      data.token,
    );
    return attachAccounts(res, [data.token, ...others]);
  } catch (e) {
    return errorResponse(e);
  }
}
