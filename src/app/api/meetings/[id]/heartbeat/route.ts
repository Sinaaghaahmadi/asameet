import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { heartbeatMeeting } from "@/lib/server/pilot-meetings";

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
    return NextResponse.json(await heartbeatMeeting(id, user));
  } catch (e) {
    return errorResponse(e);
  }
}
