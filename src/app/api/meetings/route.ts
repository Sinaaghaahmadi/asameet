import { NextResponse } from "next/server";
import { errorResponse, requireToken } from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { listPilotMeetings } from "@/lib/server/pilot-summary";

export const runtime = "nodejs";

export async function GET() {
  try {
    const token = await requireToken();
    const user = await requireNeonUser(token);
    return NextResponse.json(await listPilotMeetings(user));
  } catch (e) {
    return errorResponse(e);
  }
}
