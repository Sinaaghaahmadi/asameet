import { NextRequest, NextResponse } from "next/server";
import { ApiError, assertSameOrigin, errorResponse } from "@/lib/server/api";
import { requestEmailAuth } from "@/lib/server/pilot-auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const body = (await req.json().catch(() => null)) as {
      email?: string;
    } | null;
    if (typeof body?.email !== "string" || !body.email.trim()) {
      throw new ApiError("bad_request", 400);
    }
    const result = await requestEmailAuth(req, body.email);
    return NextResponse.json({
      ok: true,
      email: result.email,
      ttl: result.ttl,
      ...(result.previewOtp ? { previewOtp: result.previewOtp } : {}),
      ...(result.previewMagicLink
        ? { previewMagicLink: result.previewMagicLink }
        : {}),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
