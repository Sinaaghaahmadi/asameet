import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { joinPilotMeeting } from "@/lib/server/pilot-meetings";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    assertSameOrigin(req);
    const { id } = await ctx.params;
    const token = await requireToken();
    const user = await requireNeonUser(token);
    const body = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const meeting = await joinPilotMeeting(user, { ...body, meetingId: id });
    return NextResponse.json({ meeting });
  } catch (e) {
    return errorResponse(e);
  }
}
