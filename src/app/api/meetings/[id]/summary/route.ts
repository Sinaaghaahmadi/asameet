import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import {
  getMeetingSummary,
  saveMeetingSummary,
} from "@/lib/server/pilot-summary";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json(await getMeetingSummary(id, user));
  } catch (e) {
    return errorResponse(e);
  }
}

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
    return NextResponse.json(await saveMeetingSummary(id, user, body));
  } catch (e) {
    return errorResponse(e);
  }
}
