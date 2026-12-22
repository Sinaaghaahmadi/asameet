import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { transferMeetingSummary } from "@/lib/server/pilot-summary";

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
    const body = await req.json().catch(() => null);
    return NextResponse.json(await transferMeetingSummary(id, user, body));
  } catch (e) {
    return errorResponse(e);
  }
}
