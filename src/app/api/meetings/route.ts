import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { createPilotMeeting } from "@/lib/server/pilot-meetings";
import { isQaRequest } from "@/lib/server/pilot-test-flag";
import { listPilotMeetings } from "@/lib/server/pilot-summary";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json(
      await listPilotMeetings(user, { includeTest: isQaRequest(req) }),
    );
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
    const meeting = await createPilotMeeting(user, body, "desktop", {
      isTest: isQaRequest(req),
    });
    return NextResponse.json({ meeting }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
