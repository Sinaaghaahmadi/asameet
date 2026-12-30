-- AsaTalk / AsaMeet v2 additive schema. Idempotent.

CREATE TABLE IF NOT EXISTS analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  session_id text,
  room_id uuid REFERENCES meetings(id) ON DELETE SET NULL,
  channel_id uuid REFERENCES channels(id) ON DELETE SET NULL,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  referrer text,
  device_type text,
  lang text,
  properties_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_name_time
  ON analytics_events USING btree (event_name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_time
  ON analytics_events USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_room_time
  ON analytics_events USING btree (room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS meeting_memories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  channel_message_id uuid,
  summary_fa text NOT NULL,
  summary_en text NOT NULL,
  decisions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  action_items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  open_questions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  whiteboard_snapshot text,
  is_mock boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meeting_memories_meeting
  ON meeting_memories USING btree (meeting_id, created_at DESC);

CREATE TABLE IF NOT EXISTS meeting_whiteboard_ops (
  id bigserial PRIMARY KEY,
  meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  op jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meeting_whiteboard_ops_meeting
  ON meeting_whiteboard_ops USING btree (meeting_id, id);

CREATE TABLE IF NOT EXISTS pilot_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE meetings ADD COLUMN IF NOT EXISTS whiteboard_state_json jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS whiteboard_snapshot text;
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS slug text;

ALTER TABLE meeting_participants ADD COLUMN IF NOT EXISTS rejoin_count integer NOT NULL DEFAULT 0;
ALTER TABLE meeting_participants ADD COLUMN IF NOT EXISTS used_screen_share boolean NOT NULL DEFAULT false;
ALTER TABLE meeting_participants ADD COLUMN IF NOT EXISTS used_whiteboard boolean NOT NULL DEFAULT false;
ALTER TABLE meeting_participants ADD COLUMN IF NOT EXISTS drop_count integer NOT NULL DEFAULT 0;
ALTER TABLE meeting_participants ADD COLUMN IF NOT EXISTS hand_raised boolean NOT NULL DEFAULT false;
ALTER TABLE meeting_participants ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

ALTER TABLE meeting_summaries ADD COLUMN IF NOT EXISTS summary_en text;
ALTER TABLE meeting_summaries ADD COLUMN IF NOT EXISTS action_items_json jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE meeting_summaries ADD COLUMN IF NOT EXISTS whiteboard_snapshot text;

ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS utm_source text;
