import { NextRequest, NextResponse } from "next/server";
import { errorResponse, requireToken } from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { listPilotChannelMessages } from "@/lib/server/pilot-summary";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json(await listPilotChannelMessages(id, user));
  } catch (e) {
    return errorResponse(e);
  }
}
