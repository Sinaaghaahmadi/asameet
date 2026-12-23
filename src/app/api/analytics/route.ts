import { NextRequest, NextResponse } from "next/server";
import { errorResponse, sessionToken } from "@/lib/server/api";
import { lookupNeonSession } from "@/lib/server/pilot-auth";
import { logAnalyticsEvent } from "@/lib/server/pilot-analytics";
import { isAnalyticsEventName } from "@/lib/pilot/events";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const eventName = typeof body.eventName === "string" ? body.eventName : "";
    if (
      !isAnalyticsEventName(eventName) &&
      eventName !== "webrtc_connect_failed"
    ) {
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    }
    const token = await sessionToken();
    const user = token ? await lookupNeonSession(token) : null;
    const publicEvents = new Set([
      "landing_or_invite_viewed",
      "email_auth_failed",
    ]);
    if (!user && !publicEvents.has(eventName)) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    await logAnalyticsEvent({
      eventName,
      userId: user?.id ?? null,
      sessionId: typeof body.sessionId === "string" ? body.sessionId : null,
      roomId: typeof body.roomId === "string" ? body.roomId : null,
      channelId: typeof body.channelId === "string" ? body.channelId : null,
      utmSource: typeof body.utmSource === "string" ? body.utmSource : null,
      utmMedium: typeof body.utmMedium === "string" ? body.utmMedium : null,
      utmCampaign:
        typeof body.utmCampaign === "string" ? body.utmCampaign : null,
      referrer: typeof body.referrer === "string" ? body.referrer : null,
      deviceType: typeof body.deviceType === "string" ? body.deviceType : null,
      lang: typeof body.lang === "string" ? body.lang : null,
      properties:
        body.properties && typeof body.properties === "object"
          ? (body.properties as Record<string, unknown>)
          : {},
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
