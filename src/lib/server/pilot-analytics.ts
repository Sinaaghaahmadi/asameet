import { neonQuery } from "@/lib/server/neon";
import { ensurePilotV2Schema } from "@/lib/server/pilot-schema";
import {
  isAnalyticsEventName,
  type AnalyticsEventName,
} from "@/lib/pilot/events";

export interface AnalyticsEventInput {
  eventName: AnalyticsEventName | string;
  userId?: string | null;
  inviteId?: string | null;
  sessionId?: string | null;
  roomId?: string | null;
  channelId?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  referrer?: string | null;
  deviceType?: string | null;
  lang?: string | null;
  properties?: Record<string, unknown>;
}

export async function logAnalyticsEvent(
  input: AnalyticsEventInput,
): Promise<void> {
  if (
    !isAnalyticsEventName(input.eventName) &&
    input.eventName !== "webrtc_connect_failed"
  ) {
    return;
  }
  try {
    await ensurePilotV2Schema();
    await neonQuery(
      `INSERT INTO analytics_events (
          event_name, user_id, session_id, room_id, channel_id,
          utm_source, utm_medium, utm_campaign, referrer,
          device_type, lang, properties_json
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb)`,
      [
        input.eventName,
        input.userId ?? null,
        input.sessionId ?? null,
        input.roomId ?? null,
        input.channelId ?? null,
        input.utmSource ?? null,
        input.utmMedium ?? null,
        input.utmCampaign ?? null,
        input.referrer ?? null,
        input.deviceType ?? null,
        input.lang ?? null,
        JSON.stringify(input.properties ?? {}),
      ],
    );
  } catch {
    /* analytics must never break the product path */
  }
}

export function periodStart(period: string): Date | null {
  const now = Date.now();
  if (period === "24h") return new Date(now - 24 * 60 * 60 * 1000);
  if (period === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (period === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  return null;
}
