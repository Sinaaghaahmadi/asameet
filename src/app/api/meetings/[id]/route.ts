import { NextRequest, NextResponse } from "next/server";
import { errorResponse, requireToken } from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { getPilotMeeting } from "@/lib/server/pilot-meetings";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json({ meeting: await getPilotMeeting(id, user) });
  } catch (e) {
    return errorResponse(e);
  }
}
