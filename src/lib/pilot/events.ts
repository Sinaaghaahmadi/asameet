export const ANALYTICS_EVENTS = [
  "landing_or_invite_viewed",
  "pilot_invite_created",
  "email_auth_requested",
  "email_auth_verified",
  "email_auth_failed",
  "dm_or_channel_message_sent",
  "meeting_started",
  "join_attempt_started",
  "participant_joined",
  "participant_rejoin_attempted",
  "participant_rejoined_success",
  "pip_docked",
  "screen_share_toggled",
  "whiteboard_interacted",
  "fullscreen_toggled",
  "ai_summary_generated",
  "decisions_pushed_to_asatalk",
  "action_item_completed",
] as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[number];

export function isAnalyticsEventName(
  value: string,
): value is AnalyticsEventName {
  return (ANALYTICS_EVENTS as readonly string[]).includes(value);
}
