import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { joinPilotMeeting } from "@/lib/server/pilot-meetings";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const token = await requireToken();
    const user = await requireNeonUser(token);
    const body = await req.json().catch(() => ({}));
    const meeting = await joinPilotMeeting(user, body);
    return NextResponse.json({ meeting });
  } catch (e) {
    return errorResponse(e);
  }
}
