-- WebRTC signaling mailbox for Neon-backed pilot meetings.
-- Idempotent: safe to re-run. The app also ensures this table at runtime
-- so Vercel Preview works without a separate migrate step.

CREATE TABLE IF NOT EXISTS meeting_signals (
  id bigserial PRIMARY KEY,
  meeting_id uuid NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meeting_signals_meeting
  ON meeting_signals USING btree (meeting_id, id);
