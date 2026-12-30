import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import {
  appendWhiteboardOp,
  listWhiteboardOps,
  saveWhiteboardSnapshot,
} from "@/lib/server/pilot-meetings";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const token = await requireToken();
    const user = await requireNeonUser(token);
    const after = Number(req.nextUrl.searchParams.get("after") ?? "0");
    return NextResponse.json(await listWhiteboardOps(id, user, after));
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
    const body = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (typeof body.snapshot === "string") {
      return NextResponse.json(
        await saveWhiteboardSnapshot(id, user, body.snapshot),
      );
    }
    return NextResponse.json(await appendWhiteboardOp(id, user, body));
  } catch (e) {
    return errorResponse(e);
  }
}
