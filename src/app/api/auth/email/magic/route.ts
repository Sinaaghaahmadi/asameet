import { NextRequest, NextResponse } from "next/server";
import { ApiError, attachSession } from "@/lib/server/api";
import { appOrigin } from "@/lib/server/email";
import { requestOrigin, verifyMagicLink } from "@/lib/server/pilot-auth";

export const runtime = "nodejs";

function redirectTo(req: NextRequest, path: string): URL {
  return new URL(path, appOrigin(requestOrigin(req)));
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  try {
    const data = await verifyMagicLink(req, token);
    const res = NextResponse.redirect(redirectTo(req, "/"));
    return attachSession(res, data.token);
  } catch (e) {
    const code = e instanceof ApiError ? e.code : "server_error";
    return NextResponse.redirect(
      redirectTo(req, `/?auth_error=${encodeURIComponent(code)}`),
    );
  }
}
