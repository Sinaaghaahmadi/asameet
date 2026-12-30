import { NextRequest, NextResponse } from "next/server";
import { errorResponse, requireToken } from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { getPilotMeetingByCode } from "@/lib/server/pilot-meetings";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await ctx.params;
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json({
      meeting: await getPilotMeetingByCode(code, user),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
