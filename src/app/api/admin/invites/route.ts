import { NextRequest, NextResponse } from "next/server";
import {
  assertSameOrigin,
  errorResponse,
  requireToken,
} from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import {
  createPilotInvite,
  requirePilotAdmin,
  revokePilotInvite,
  setInviteOnly,
} from "@/lib/server/pilot-admin";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const token = await requireToken();
    const user = await requireNeonUser(token);
    await requirePilotAdmin(user);
    const body = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (body.action === "revoke" && typeof body.inviteId === "string") {
      return NextResponse.json(await revokePilotInvite(body.inviteId));
    }
    if (typeof body.inviteOnly === "boolean") {
      return NextResponse.json(await setInviteOnly(body.inviteOnly));
    }
    return NextResponse.json(await createPilotInvite(user, body), {
      status: 201,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
