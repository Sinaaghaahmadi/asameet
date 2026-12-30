-- AsaTalk / AsaMeet pilot core schema (Neon Postgres 18).
-- Idempotent: safe to re-run against the live `neondb` where these 12 tables
-- already exist. Matches the production column, constraint, and index set.

CREATE TABLE IF NOT EXISTS pilot_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  email_hash text NOT NULL,
  display_name text,
  role text NOT NULL DEFAULT 'member',
  wave text NOT NULL DEFAULT 'pilot_2',
  status text NOT NULL DEFAULT 'active',
  invited_by_email text,
  accepted_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pilot_invites_email_unique UNIQUE (email),
  CONSTRAINT pilot_invites_email_check CHECK (
    (email = lower(TRIM(BOTH FROM email))) AND (POSITION('@' IN email) > 1)
  ),
  CONSTRAINT pilot_invites_role_check CHECK (role = ANY (ARRAY['owner'::text, 'member'::text])),
  CONSTRAINT pilot_invites_status_check CHECK (status = ANY (ARRAY['active'::text, 'accepted'::text, 'revoked'::text])),
  CONSTRAINT pilot_invites_wave_check CHECK (wave = ANY (ARRAY['pilot_2'::text, 'pilot_10'::text, 'reserve'::text]))
);

CREATE INDEX IF NOT EXISTS idx_pilot_invites_status_wave
  ON pilot_invites USING btree (status, wave);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_id uuid NOT NULL,
  email text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'member',
  preferred_locale text NOT NULL DEFAULT 'fa',
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_invite_id_key UNIQUE (invite_id),
  CONSTRAINT users_email_key UNIQUE (email),
  CONSTRAINT users_email_check CHECK (email = lower(TRIM(BOTH FROM email))),
  CONSTRAINT users_preferred_locale_check CHECK (
    preferred_locale = ANY (ARRAY['fa'::text, 'en'::text, 'fr'::text, 'de'::text, 'ar'::text])
  ),
  CONSTRAINT users_role_check CHECK (role = ANY (ARRAY['owner'::text, 'member'::text])),
  CONSTRAINT users_invite_id_fkey FOREIGN KEY (invite_id) REFERENCES pilot_invites(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS email_auth_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_id uuid NOT NULL,
  email text NOT NULL,
  otp_code_hash text NOT NULL,
  magic_token_hash text NOT NULL,
  delivery_status text NOT NULL DEFAULT 'queued',
  delivery_latency_ms integer,
  attempts smallint NOT NULL DEFAULT 0,
  max_attempts smallint NOT NULL DEFAULT 5,
  verified_method text,
  expires_at timestamptz NOT NULL DEFAULT (now() + '00:10:00'::interval),
  consumed_at timestamptz,
  requested_ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT email_auth_tokens_magic_token_hash_key UNIQUE (magic_token_hash),
  CONSTRAINT email_auth_tokens_attempts_check CHECK (attempts >= 0),
  CONSTRAINT email_auth_tokens_delivery_latency_ms_check CHECK (
    (delivery_latency_ms IS NULL) OR (delivery_latency_ms >= 0)
  ),
  CONSTRAINT email_auth_tokens_delivery_status_check CHECK (
    delivery_status = ANY (ARRAY['queued'::text, 'delivered'::text, 'failed'::text])
  ),
  CONSTRAINT email_auth_tokens_email_check CHECK (email = lower(TRIM(BOTH FROM email))),
  CONSTRAINT email_auth_tokens_max_attempts_check CHECK (max_attempts > 0),
  CONSTRAINT email_auth_tokens_valid_window CHECK (expires_at > created_at),
  CONSTRAINT email_auth_tokens_verified_method_check CHECK (
    verified_method = ANY (ARRAY['email_otp'::text, 'magic_link'::text])
  ),
  CONSTRAINT email_auth_tokens_invite_id_fkey FOREIGN KEY (invite_id) REFERENCES pilot_invites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_email_auth_tokens_email_recent
  ON email_auth_tokens USING btree (email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_auth_tokens_active
  ON email_auth_tokens USING btree (email, expires_at) WHERE (consumed_at IS NULL);

CREATE TABLE IF NOT EXISTS user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  session_token_hash text NOT NULL,
  device_type text NOT NULL DEFAULT 'desktop',
  device_label text,
  user_agent text,
  ip_address inet,
  auth_method text NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_sessions_session_token_hash_key UNIQUE (session_token_hash),
  CONSTRAINT user_sessions_auth_method_check CHECK (
    auth_method = ANY (ARRAY['email_otp'::text, 'magic_link'::text])
  ),
  CONSTRAINT user_sessions_device_type_check CHECK (
    device_type = ANY (ARRAY['desktop'::text, 'mobile'::text, 'tablet'::text, 'unknown'::text])
  ),
  CONSTRAINT user_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user_active
  ON user_sessions USING btree (user_id, expires_at) WHERE (revoked_at IS NULL);

CREATE TABLE IF NOT EXISTS channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text,
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'group',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channels_slug_key UNIQUE (slug),
  CONSTRAINT channels_kind_check CHECK (kind = ANY (ARRAY['dm'::text, 'group'::text, 'pilot'::text])),
  CONSTRAINT channels_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS channel_members (
  channel_id uuid NOT NULL,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id),
  CONSTRAINT channel_members_role_check CHECK (role = ANY (ARRAY['owner'::text, 'member'::text])),
  CONSTRAINT channel_members_channel_id_fkey FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE CASCADE,
  CONSTRAINT channel_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL,
  title text NOT NULL,
  host_user_id uuid NOT NULL,
  linked_channel_id uuid,
  status text NOT NULL DEFAULT 'scheduled',
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  max_concurrent_users smallint NOT NULL DEFAULT 0,
  drop_count smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meetings_room_code_key UNIQUE (room_code),
  CONSTRAINT meetings_drop_count_check CHECK (drop_count >= 0),
  CONSTRAINT meetings_duration_seconds_check CHECK (
    (duration_seconds IS NULL) OR (duration_seconds >= 0)
  ),
  CONSTRAINT meetings_max_concurrent_users_check CHECK (max_concurrent_users >= 0),
  CONSTRAINT meetings_status_check CHECK (
    status = ANY (ARRAY['scheduled'::text, 'live'::text, 'ended'::text, 'failed'::text])
  ),
  CONSTRAINT meetings_host_user_id_fkey FOREIGN KEY (host_user_id) REFERENCES users(id) ON DELETE RESTRICT,
  CONSTRAINT meetings_linked_channel_id_fkey FOREIGN KEY (linked_channel_id) REFERENCES channels(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS meeting_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL,
  user_id uuid NOT NULL,
  device_type text NOT NULL DEFAULT 'desktop',
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  CONSTRAINT meeting_participants_device_type_check CHECK (
    device_type = ANY (ARRAY['desktop'::text, 'mobile'::text, 'tablet'::text, 'unknown'::text])
  ),
  CONSTRAINT meeting_participants_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
  CONSTRAINT meeting_participants_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_meeting_participants_meeting
  ON meeting_participants USING btree (meeting_id, joined_at);

CREATE TABLE IF NOT EXISTS meeting_summaries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL,
  language text NOT NULL DEFAULT 'fa',
  executive_summary text NOT NULL,
  is_mock boolean NOT NULL DEFAULT false,
  generation_latency_ms integer NOT NULL,
  model_name text,
  transcript_word_count integer,
  transferred_channel_id uuid,
  transferred_message_id uuid,
  transferred_by uuid,
  transferred_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meeting_summaries_generation_latency_ms_check CHECK (generation_latency_ms >= 0),
  CONSTRAINT meeting_summaries_transcript_word_count_check CHECK (
    (transcript_word_count IS NULL) OR (transcript_word_count >= 0)
  ),
  CONSTRAINT meeting_summaries_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
  CONSTRAINT meeting_summaries_transferred_by_fkey FOREIGN KEY (transferred_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT meeting_summaries_transferred_channel_id_fkey FOREIGN KEY (transferred_channel_id) REFERENCES channels(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_meeting_summaries_meeting
  ON meeting_summaries USING btree (meeting_id, created_at DESC);

CREATE TABLE IF NOT EXISTS meeting_summary_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  summary_id uuid NOT NULL,
  item_kind text NOT NULL,
  position smallint NOT NULL,
  title text NOT NULL,
  owner_name text,
  owner_user_id uuid,
  due_or_condition text,
  status text NOT NULL DEFAULT 'confirmed',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meeting_summary_items_unique_pos UNIQUE (summary_id, item_kind, position),
  CONSTRAINT meeting_summary_items_decision_requires_owner CHECK (
    (item_kind <> 'decision'::text) OR ((owner_name IS NOT NULL) AND (length(TRIM(BOTH FROM owner_name)) > 0))
  ),
  CONSTRAINT meeting_summary_items_item_kind_check CHECK (
    item_kind = ANY (ARRAY['decision'::text, 'open_discussion'::text])
  ),
  CONSTRAINT meeting_summary_items_open_status CHECK (
    (item_kind <> 'open_discussion'::text) OR (status = 'open'::text)
  ),
  CONSTRAINT meeting_summary_items_position_check CHECK (position > 0),
  CONSTRAINT meeting_summary_items_status_check CHECK (
    status = ANY (ARRAY['confirmed'::text, 'open'::text, 'in_progress'::text, 'done'::text])
  ),
  CONSTRAINT meeting_summary_items_summary_id_fkey FOREIGN KEY (summary_id) REFERENCES meeting_summaries(id) ON DELETE CASCADE,
  CONSTRAINT meeting_summary_items_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_meeting_summary_items_summary
  ON meeting_summary_items USING btree (summary_id, item_kind, position);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL,
  sender_id uuid,
  message_type text NOT NULL DEFAULT 'text',
  body text NOT NULL,
  summary_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_message_type_check CHECK (
    message_type = ANY (ARRAY['text'::text, 'meeting_summary_card'::text, 'system'::text])
  ),
  CONSTRAINT messages_channel_id_fkey FOREIGN KEY (channel_id) REFERENCES channels(id) ON DELETE CASCADE,
  CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT messages_summary_id_fkey FOREIGN KEY (summary_id) REFERENCES meeting_summaries(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_channel_created
  ON messages USING btree (channel_id, created_at DESC);

CREATE TABLE IF NOT EXISTS pilot_kpi_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name text NOT NULL,
  user_id uuid,
  meeting_id uuid,
  invite_id uuid,
  latency_ms integer,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pilot_kpi_events_event_name_check CHECK (
    event_name = ANY (ARRAY[
      'pilot_invite_created'::text,
      'email_auth_requested'::text,
      'email_auth_delivered'::text,
      'email_auth_verified'::text,
      'device_linked'::text,
      'dm_sent'::text,
      'dm_delivered'::text,
      'meeting_started'::text,
      'participant_joined'::text,
      'screen_share_toggled'::text,
      'ai_summary_generated'::text,
      'decisions_pushed_to_asatalk'::text,
      'audio_or_summary_issue_reported'::text
    ])
  ),
  CONSTRAINT pilot_kpi_events_latency_ms_check CHECK (
    (latency_ms IS NULL) OR (latency_ms >= 0)
  ),
  CONSTRAINT pilot_kpi_events_invite_id_fkey FOREIGN KEY (invite_id) REFERENCES pilot_invites(id) ON DELETE SET NULL,
  CONSTRAINT pilot_kpi_events_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE SET NULL,
  CONSTRAINT pilot_kpi_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pilot_kpi_events_name_time
  ON pilot_kpi_events USING btree (event_name, created_at DESC);
