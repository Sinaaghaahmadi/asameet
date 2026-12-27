import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { createPilotChannel } from "@/lib/server/pilot-channels";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { listPilotChannels } from "@/lib/server/pilot-channels";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json(await listPilotChannels(user));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const token = await requireToken();
    const user = await requireNeonUser(token);
    const body = await req.json().catch(() => ({}));
    return NextResponse.json(await createPilotChannel(user, body), {
      status: 201,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
