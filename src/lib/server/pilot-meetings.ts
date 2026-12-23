import { randomBytes } from "crypto";
import { ApiError } from "@/lib/server/api";
import { neonOne, neonQuery, withNeonTransaction } from "@/lib/server/neon";
import { type PilotUserRow } from "@/lib/server/pilot-auth";
import {
  assertUuid,
  getMeetingSummary,
  saveMeetingSummary,
} from "@/lib/server/pilot-summary";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_ACTIVE_PARTICIPANTS = 2;
const SIGNAL_KINDS = new Set([
  "offer",
  "answer",
  "ice",
  "state",
  "restart",
  "bye",
  "hello",
]);

let schemaReady: Promise<void> | null = null;

export interface PilotMeetingDetail {
  id: string;
  title: string;
  status: string;
  roomCode: string;
  joinPath: string;
  hostUserId: string;
  hostName: string;
  linkedChannelId: string | null;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  createdAt: string;
  participantCount: number;
  isHost: boolean;
  participants: {
    userId: string;
    displayName: string;
    joinedAt: string;
    leftAt: string | null;
  }[];
}

interface MeetingRow {
  id: string;
  room_code: string;
  title: string;
  host_user_id: string;
  host_name: string;
  linked_channel_id: string | null;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export function joinPathFor(roomCode: string): string {
  return `/?join=${encodeURIComponent(roomCode)}`;
}

export async function ensurePilotMeetingSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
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
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  await schemaReady;
}

function makeRoomCode(): string {
  const bytes = randomBytes(8);
  let code = "";
  for (const byte of bytes) code += ROOM_ALPHABET[byte % ROOM_ALPHABET.length];
  return code;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

async function loadMeetingRow(meetingId: string): Promise<MeetingRow> {
  const row = await neonOne<MeetingRow>(
    `SELECT m.id, m.room_code, m.title, m.host_user_id, u.display_name AS host_name,
            m.linked_channel_id, m.status, m.started_at, m.ended_at,
            m.duration_seconds, m.created_at
       FROM meetings m
       JOIN users u ON u.id = m.host_user_id
      WHERE m.id = $1`,
    [meetingId],
  );
  if (!row) throw new ApiError("not_found", 404);
  return row;
}

async function loadMeetingByCode(roomCode: string): Promise<MeetingRow> {
  const row = await neonOne<MeetingRow>(
    `SELECT m.id, m.room_code, m.title, m.host_user_id, u.display_name AS host_name,
            m.linked_channel_id, m.status, m.started_at, m.ended_at,
            m.duration_seconds, m.created_at
       FROM meetings m
       JOIN users u ON u.id = m.host_user_id
      WHERE m.room_code = $1`,
    [roomCode],
  );
  if (!row)
    throw new ApiError("not_found", 404, "جلسه‌ای با این لینک پیدا نشد.");
  return row;
}

async function listParticipants(meetingId: string) {
  return neonQuery<{
    user_id: string;
    display_name: string;
    joined_at: string;
    left_at: string | null;
  }>(
    `SELECT p.user_id, u.display_name, p.joined_at, p.left_at
       FROM meeting_participants p
       JOIN users u ON u.id = p.user_id
      WHERE p.meeting_id = $1
      ORDER BY p.joined_at ASC`,
    [meetingId],
  );
}

async function presentMeeting(
  row: MeetingRow,
  user: PilotUserRow,
): Promise<PilotMeetingDetail> {
  const participants = await listParticipants(row.id);
  const active = participants.filter((item) => !item.left_at);
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    roomCode: row.room_code,
    joinPath: joinPathFor(row.room_code),
    hostUserId: row.host_user_id,
    hostName: row.host_name,
    linkedChannelId: row.linked_channel_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
    participantCount: active.length || participants.length,
    isHost: row.host_user_id === user.id,
    participants: participants.map((item) => ({
      userId: item.user_id,
      displayName: item.display_name,
      joinedAt: item.joined_at,
      leftAt: item.left_at,
    })),
  };
}

async function requireMeetingViewer(
  meetingId: string,
  user: PilotUserRow,
): Promise<MeetingRow> {
  const meeting = await loadMeetingRow(meetingId);
  if (meeting.host_user_id === user.id) return meeting;
  const participant = await neonOne<{ id: string }>(
    `SELECT id FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2 LIMIT 1`,
    [meetingId, user.id],
  );
  if (participant) return meeting;
  if (meeting.status === "live" || meeting.status === "scheduled")
    return meeting;
  throw new ApiError("forbidden", 403);
}

async function addParticipant(
  meeting: MeetingRow,
  user: PilotUserRow,
  deviceType: string,
): Promise<void> {
  if (meeting.status === "ended" || meeting.status === "failed") {
    throw new ApiError("bad_request", 400, "این جلسه پایان یافته است.");
  }
  const existing = await neonOne<{ id: string; left_at: string | null }>(
    `SELECT id, left_at FROM meeting_participants
      WHERE meeting_id = $1 AND user_id = $2
      ORDER BY joined_at DESC LIMIT 1`,
    [meeting.id, user.id],
  );
  if (existing && !existing.left_at) {
    if (meeting.linked_channel_id) {
      await neonQuery(
        `INSERT INTO channel_members (channel_id, user_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (channel_id, user_id) DO NOTHING`,
        [
          meeting.linked_channel_id,
          user.id,
          meeting.host_user_id === user.id ? "owner" : "member",
        ],
      );
    }
    return;
  }

  const active = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT user_id)::text AS count
       FROM meeting_participants
      WHERE meeting_id = $1 AND left_at IS NULL`,
    [meeting.id],
  );
  if (Number(active?.count ?? 0) >= MAX_ACTIVE_PARTICIPANTS) {
    throw new ApiError("meeting_full", 409, "ظرفیت این جلسه پایلوت تکمیل است.");
  }

  if (existing) {
    await neonQuery(
      `UPDATE meeting_participants
          SET left_at = NULL, joined_at = now(), device_type = $2
        WHERE id = $1`,
      [existing.id, deviceType],
    );
  } else {
    await neonQuery(
      `INSERT INTO meeting_participants (meeting_id, user_id, device_type)
       VALUES ($1, $2, $3)`,
      [meeting.id, user.id, deviceType],
    );
  }

  if (meeting.linked_channel_id) {
    await neonQuery(
      `INSERT INTO channel_members (channel_id, user_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (channel_id, user_id) DO NOTHING`,
      [
        meeting.linked_channel_id,
        user.id,
        meeting.host_user_id === user.id ? "owner" : "member",
      ],
    );
  }

  const concurrent = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT user_id)::text AS count
       FROM meeting_participants
      WHERE meeting_id = $1 AND left_at IS NULL`,
    [meeting.id],
  );
  await neonQuery(
    `UPDATE meetings
        SET status = 'live',
            started_at = COALESCE(started_at, now()),
            max_concurrent_users = GREATEST(max_concurrent_users, $2)
      WHERE id = $1`,
    [meeting.id, Number(concurrent?.count ?? 1)],
  );
  await neonQuery(
    `INSERT INTO pilot_kpi_events (event_name, user_id, meeting_id, payload)
     VALUES ('participant_joined', $1, $2, $3::jsonb)`,
    [user.id, meeting.id, JSON.stringify({ roomCode: meeting.room_code })],
  );
}

export async function createPilotMeeting(
  user: PilotUserRow,
  rawBody: unknown,
  deviceType = "desktop",
): Promise<PilotMeetingDetail> {
  await ensurePilotMeetingSchema();
  const body = asRecord(rawBody);
  const requestedTitle =
    typeof body.title === "string" ? body.title.trim() : "";

  const created = await withNeonTransaction(async (client) => {
    let roomCode = makeRoomCode();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const clash = await client.query<{ id: string }>(
        `SELECT id FROM meetings WHERE room_code = $1`,
        [roomCode],
      );
      if (!clash.rows[0]) break;
      roomCode = makeRoomCode();
    }
    const title = (requestedTitle || `جلسه پایلوت آسامیت · ${roomCode}`).slice(
      0,
      120,
    );

    const channel = await client.query<{ id: string }>(
      `INSERT INTO channels (slug, title, kind, created_by)
       VALUES ($1, $2, 'pilot', $3)
       RETURNING id`,
      [
        `meet-${roomCode.toLowerCase()}`,
        `گفتگوی ${title}`.slice(0, 80),
        user.id,
      ],
    );
    const channelId = channel.rows[0].id;
    await client.query(
      `INSERT INTO channel_members (channel_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [channelId, user.id],
    );
    const meeting = await client.query<{ id: string }>(
      `INSERT INTO meetings (
          room_code, title, host_user_id, linked_channel_id, status, started_at
        ) VALUES ($1, $2, $3, $4, 'live', now())
        RETURNING id`,
      [roomCode, title.slice(0, 120), user.id, channelId],
    );
    const meetingId = meeting.rows[0].id;
    await client.query(
      `INSERT INTO meeting_participants (meeting_id, user_id, device_type)
       VALUES ($1, $2, $3)`,
      [meetingId, user.id, deviceType],
    );
    await client.query(
      `INSERT INTO messages (channel_id, sender_id, message_type, body, metadata)
       VALUES ($1, $2, 'system', $3, $4::jsonb)`,
      [
        channelId,
        user.id,
        `${user.display_name} جلسه را شروع کرد.`,
        JSON.stringify({ meetingId, kind: "meeting_started" }),
      ],
    );
    await client.query(
      `INSERT INTO pilot_kpi_events (event_name, user_id, meeting_id, payload)
       VALUES ('meeting_started', $1, $2, $3::jsonb)`,
      [user.id, meetingId, JSON.stringify({ roomCode, title })],
    );
    return meetingId;
  });

  return presentMeeting(await loadMeetingRow(created), user);
}

export async function getPilotMeeting(
  meetingId: string,
  user: PilotUserRow,
): Promise<PilotMeetingDetail> {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  return presentMeeting(meeting, user);
}

export async function joinPilotMeeting(
  user: PilotUserRow,
  rawBody: unknown,
  deviceType = "desktop",
): Promise<PilotMeetingDetail> {
  await ensurePilotMeetingSchema();
  const body = asRecord(rawBody);
  const meetingId =
    typeof body.meetingId === "string"
      ? body.meetingId
      : typeof body.meeting_id === "string"
        ? body.meeting_id
        : "";
  const roomCodeRaw =
    typeof body.roomCode === "string"
      ? body.roomCode
      : typeof body.room_code === "string"
        ? body.room_code
        : typeof body.join === "string"
          ? body.join
          : "";
  const roomCode = roomCodeRaw.trim().toUpperCase();
  const meeting = meetingId
    ? await loadMeetingRow(assertUuid(meetingId))
    : roomCode
      ? await loadMeetingByCode(roomCode)
      : null;
  if (!meeting)
    throw new ApiError("bad_request", 400, "کد یا لینک جلسه معتبر نیست.");
  await addParticipant(meeting, user, deviceType);
  return presentMeeting(await loadMeetingRow(meeting.id), user);
}

export async function leavePilotMeeting(
  meetingId: string,
  user: PilotUserRow,
): Promise<PilotMeetingDetail> {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  await neonQuery(
    `UPDATE meeting_participants
        SET left_at = now()
      WHERE meeting_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [meetingId, user.id],
  );
  return presentMeeting(await loadMeetingRow(meeting.id), user);
}

function extractDecisions(lines: string[], hostName: string) {
  const decisions = lines
    .filter((line) => /تصمیم|مقرر شد|توافق/.test(line))
    .slice(0, 5)
    .map((line) => ({
      title: line.slice(0, 180),
      ownerName: hostName,
      status: "confirmed",
    }));
  if (decisions.length === 0) {
    decisions.push({
      title: "ادامه هماهنگی پایلوت دو نفره پس از این جلسه",
      ownerName: hostName,
      status: "confirmed",
    });
  }
  return decisions;
}

function extractOpenDiscussions(lines: string[]) {
  return lines
    .filter((line) => /[؟?]|باز|بعدا|پیگیری/.test(line))
    .slice(0, 5)
    .map((line) => ({ title: line.slice(0, 180) }));
}

async function generateMeetingSummary(meeting: MeetingRow, user: PilotUserRow) {
  const existing = await neonOne<{ id: string }>(
    `SELECT id FROM meeting_summaries WHERE meeting_id = $1 LIMIT 1`,
    [meeting.id],
  );
  if (existing) return getMeetingSummary(meeting.id, user);

  const participants = await listParticipants(meeting.id);
  const names = Array.from(
    new Set(participants.map((item) => item.display_name).filter(Boolean)),
  );
  const chat = meeting.linked_channel_id
    ? await neonQuery<{ body: string; message_type: string }>(
        `SELECT body, message_type FROM messages
          WHERE channel_id = $1
          ORDER BY created_at ASC`,
        [meeting.linked_channel_id],
      )
    : [];
  const chatLines = chat
    .filter((item) => item.message_type === "text")
    .map((item) => item.body.trim())
    .filter(Boolean);
  const duration = meeting.duration_seconds ?? 0;
  const minutes = Math.max(1, Math.round(duration / 60) || 1);
  const executiveSummary = [
    `جلسه «${meeting.title}» با حضور ${names.join(" و ") || meeting.host_name} برگزار شد.`,
    `مدت تقریبی جلسه ${minutes} دقیقه بود.`,
    chatLines.length
      ? `در گفتگوی جلسه ${chatLines.length} پیام ثبت شد؛ از جمله: ${chatLines.slice(0, 3).join(" / ")}`
      : "در این جلسه پیام متنی ثبت نشد و جمع‌بندی بر اساس برگزاری خود جلسه تهیه شده است.",
  ].join(" ");

  return saveMeetingSummary(meeting.id, user, {
    executiveSummary,
    isMock: false,
    modelName: "pilot-local-summary",
    language: "fa",
    generationLatencyMs: 1,
    transcriptWordCount: chatLines.join(" ").split(/\s+/).filter(Boolean)
      .length,
    decisions: extractDecisions(chatLines, meeting.host_name),
    openDiscussions: extractOpenDiscussions(chatLines),
  });
}

export async function endPilotMeeting(meetingId: string, user: PilotUserRow) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  if (meeting.status !== "ended") {
    const started = meeting.started_at
      ? new Date(meeting.started_at).getTime()
      : Date.now();
    const duration = Math.max(0, Math.round((Date.now() - started) / 1000));
    await neonQuery(
      `UPDATE meetings
          SET status = 'ended',
              ended_at = now(),
              duration_seconds = $2
        WHERE id = $1`,
      [meetingId, duration],
    );
    await neonQuery(
      `UPDATE meeting_participants
          SET left_at = COALESCE(left_at, now())
        WHERE meeting_id = $1`,
      [meetingId],
    );
    if (meeting.linked_channel_id) {
      await neonQuery(
        `INSERT INTO messages (channel_id, sender_id, message_type, body, metadata)
         VALUES ($1, $2, 'system', $3, $4::jsonb)`,
        [
          meeting.linked_channel_id,
          user.id,
          `${user.display_name} جلسه را پایان داد.`,
          JSON.stringify({ meetingId, kind: "meeting_ended" }),
        ],
      );
    }
  }
  const ended = await loadMeetingRow(meetingId);
  const summary = await generateMeetingSummary(ended, user);
  return {
    meeting: await presentMeeting(ended, user),
    summary,
  };
}

export async function postMeetingSignal(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  const body = asRecord(rawBody);
  const payload = asRecord(body.payload ?? body);
  const kind = typeof payload.kind === "string" ? payload.kind : "";
  if (!SIGNAL_KINDS.has(kind)) throw new ApiError("bad_request", 400);
  const toUserId =
    typeof body.to === "string"
      ? body.to
      : typeof body.toUserId === "string"
        ? body.toUserId
        : null;
  if (toUserId) assertUuid(toUserId);
  const inserted = await neonOne<{ id: string }>(
    `INSERT INTO meeting_signals (meeting_id, from_user_id, to_user_id, payload)
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id::text AS id`,
    [meetingId, user.id, toUserId, JSON.stringify(payload)],
  );
  return { ok: true, id: Number(inserted?.id ?? 0) };
}

export async function pollMeetingSignals(
  meetingId: string,
  user: PilotUserRow,
  after: number,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  const cursor = Number.isFinite(after) && after > 0 ? after : 0;
  const signals = await neonQuery<{
    id: string;
    from_user_id: string;
    payload: Record<string, unknown> | string;
  }>(
    `SELECT id::text AS id, from_user_id, payload
       FROM meeting_signals
      WHERE meeting_id = $1
        AND id > $2
        AND from_user_id <> $3
        AND (to_user_id IS NULL OR to_user_id = $3)
      ORDER BY id ASC
      LIMIT 200`,
    [meetingId, cursor, user.id],
  );
  return {
    meeting: await presentMeeting(meeting, user),
    signals: signals.map((row) => ({
      id: Number(row.id),
      from: row.from_user_id,
      payload:
        typeof row.payload === "string"
          ? (JSON.parse(row.payload) as Record<string, unknown>)
          : row.payload,
    })),
  };
}

export async function listMeetingMessages(
  meetingId: string,
  user: PilotUserRow,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  if (!meeting.linked_channel_id) return { messages: [] };
  await neonQuery(
    `INSERT INTO channel_members (channel_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (channel_id, user_id) DO NOTHING`,
    [
      meeting.linked_channel_id,
      user.id,
      meeting.host_user_id === user.id ? "owner" : "member",
    ],
  );
  const { listPilotChannelMessages } =
    await import("@/lib/server/pilot-summary");
  return listPilotChannelMessages(meeting.linked_channel_id, user);
}

export async function sendMeetingMessage(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  if (!meeting.linked_channel_id) throw new ApiError("bad_request", 400);
  await neonQuery(
    `INSERT INTO channel_members (channel_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (channel_id, user_id) DO NOTHING`,
    [
      meeting.linked_channel_id,
      user.id,
      meeting.host_user_id === user.id ? "owner" : "member",
    ],
  );
  const { sendPilotChannelMessage } =
    await import("@/lib/server/pilot-summary");
  return sendPilotChannelMessage(meeting.linked_channel_id, user, rawBody);
}
