import { neonQuery } from "@/lib/server/neon";

let schemaReady: Promise<void> | null = null;

async function addColumn(table: string, column: string, definition: string) {
  await neonQuery(
    `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`,
  );
}

export async function ensurePilotV2Schema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await neonQuery(`
        CREATE TABLE IF NOT EXISTS calendar_events (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          title text NOT NULL,
          starts_at timestamptz NOT NULL,
          duration_minutes int NOT NULL DEFAULT 30,
          created_by uuid REFERENCES users(id) ON DELETE SET NULL,
          channel_id uuid REFERENCES channels(id) ON DELETE SET NULL,
          meeting_code text,
          notes text,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await neonQuery(`
        CREATE INDEX IF NOT EXISTS idx_calendar_events_starts
          ON calendar_events USING btree (starts_at ASC)
      `);
      await neonQuery(`
        CREATE TABLE IF NOT EXISTS meeting_signals (
          id bigserial PRIMARY KEY,
          meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
          from_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          to_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
          payload jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await neonQuery(`
        CREATE INDEX IF NOT EXISTS idx_meeting_signals_meeting
          ON meeting_signals USING btree (meeting_id, id)
      `);
      await neonQuery(`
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
        )
      `);
      await neonQuery(`
        CREATE INDEX IF NOT EXISTS idx_analytics_events_name_time
          ON analytics_events USING btree (event_name, created_at DESC)
      `);
      await neonQuery(`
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
        )
      `);
      await neonQuery(`
        CREATE TABLE IF NOT EXISTS meeting_whiteboard_ops (
          id bigserial PRIMARY KEY,
          meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
          user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          op jsonb NOT NULL DEFAULT '{}'::jsonb,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await neonQuery(`
        CREATE INDEX IF NOT EXISTS idx_meeting_whiteboard_ops_meeting
          ON meeting_whiteboard_ops USING btree (meeting_id, id)
      `);
      await neonQuery(`
        CREATE TABLE IF NOT EXISTS pilot_settings (
          key text PRIMARY KEY,
          value jsonb NOT NULL DEFAULT '{}'::jsonb,
          updated_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await addColumn(
        "meetings",
        "whiteboard_state_json",
        "jsonb NOT NULL DEFAULT '{}'::jsonb",
      );
      await addColumn("meetings", "whiteboard_snapshot", "text");
      await addColumn("meetings", "slug", "text");
      await addColumn(
        "meeting_participants",
        "rejoin_count",
        "integer NOT NULL DEFAULT 0",
      );
      await addColumn(
        "meeting_participants",
        "used_screen_share",
        "boolean NOT NULL DEFAULT false",
      );
      await addColumn(
        "meeting_participants",
        "used_whiteboard",
        "boolean NOT NULL DEFAULT false",
      );
      await addColumn(
        "meeting_participants",
        "drop_count",
        "integer NOT NULL DEFAULT 0",
      );
      await addColumn(
        "meeting_participants",
        "hand_raised",
        "boolean NOT NULL DEFAULT false",
      );
      await addColumn("meeting_participants", "last_seen_at", "timestamptz");
      await addColumn("meeting_summaries", "summary_en", "text");
      await addColumn(
        "meeting_summaries",
        "action_items_json",
        "jsonb NOT NULL DEFAULT '[]'::jsonb",
      );
      await addColumn("meeting_summaries", "whiteboard_snapshot", "text");
      await addColumn("users", "suspended_at", "timestamptz");
      await addColumn("users", "utm_source", "text");
      // v4.0.1: additive QA flag so automated test data never leaks into the UI
      await addColumn("channels", "is_test", "boolean NOT NULL DEFAULT false");
      await addColumn("meetings", "is_test", "boolean NOT NULL DEFAULT false");
      await addColumn(
        "calendar_events",
        "is_test",
        "boolean NOT NULL DEFAULT false",
      );
      // v4.0.1: additive English titles for bilingual demo data
      await addColumn("channels", "title_en", "text");
      await addColumn("meetings", "title_en", "text");
      await addColumn("calendar_events", "title_en", "text");
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}
