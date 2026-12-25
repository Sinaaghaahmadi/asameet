import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { ApiError, errorResponse, requireToken, rpc } from "@/lib/server/api";
import type { Meeting, User } from "@/lib/types";

/** Mint a LiveKit room token only after a successful authenticated join. */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const token = await requireToken();
    const { id } = await ctx.params;
    const { user } = await rpc<{ user: User }>("api_me", { p_token: token });
    const { meeting } = await rpc<{ meeting: Meeting }>("api_meeting_action", {
      p_token: token,
      p_id_or_link: id,
      p_action: "join",
    });
    if (meeting.status === "ended") throw new ApiError("bad_request", 400);
    if (!meeting.participantIds.includes(user.id)) throw new ApiError("forbidden", 403);

    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    const url = process.env.LIVEKIT_URL;
    if (!apiKey || !apiSecret || !url) {
      throw new ApiError("livekit_unconfigured", 503);
    }

    const at = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      name: user.displayName,
    });
    at.addGrant({ roomJoin: true, room: meeting.link, canPublish: true, canSubscribe: true });
    return NextResponse.json({ token: await at.toJwt(), url, room: meeting.link });
  } catch (e) {
    return errorResponse(e);
  }
}
