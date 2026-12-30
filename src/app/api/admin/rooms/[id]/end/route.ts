import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { forceEndMeeting, requirePilotAdmin } from "@/lib/server/pilot-admin";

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
    await requirePilotAdmin(user);
    return NextResponse.json(await forceEndMeeting(user, id));
  } catch (e) {
    return errorResponse(e);
  }
}
