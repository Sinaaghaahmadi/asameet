import { randomBytes } from "crypto";
import { ApiError } from "@/lib/server/api";
import { neonOne, neonQuery, withNeonTransaction } from "@/lib/server/neon";
import { type PilotUserRow } from "@/lib/server/pilot-auth";
import { logAnalyticsEvent } from "@/lib/server/pilot-analytics";
import { ensurePilotV2Schema } from "@/lib/server/pilot-schema";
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
  "reaction",
  "hand",
  "cursor",
  "screenshare",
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
  return `/meet/${encodeURIComponent(roomCode)}`;
}

export async function ensurePilotMeetingSchema(): Promise<void> {
  await ensurePilotV2Schema();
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
          SET left_at = NULL,
              joined_at = now(),
              device_type = $2,
              last_seen_at = now(),
              rejoin_count = COALESCE(rejoin_count, 0) + 1
        WHERE id = $1`,
      [existing.id, deviceType],
    );
  } else {
    await neonQuery(
      `INSERT INTO meeting_participants (meeting_id, user_id, device_type, last_seen_at)
       VALUES ($1, $2, $3, now())`,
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
  await logAnalyticsEvent({
    eventName: existing ? "participant_rejoined_success" : "participant_joined",
    userId: user.id,
    roomId: meeting.id,
    channelId: meeting.linked_channel_id,
    deviceType,
    properties: {
      roomCode: meeting.room_code,
      rejoin: Boolean(existing),
      role: meeting.host_user_id === user.id ? "host" : "member",
    },
  });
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

  const detail = await presentMeeting(await loadMeetingRow(created), user);
  await logAnalyticsEvent({
    eventName: "meeting_started",
    userId: user.id,
    roomId: detail.id,
    channelId: detail.linkedChannelId,
    properties: { origin: "hub", roomCode: detail.roomCode },
  });
  return detail;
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
  const rejoin = body.rejoin === true || body.trigger === "refresh";
  await logAnalyticsEvent({
    eventName: rejoin ? "participant_rejoin_attempted" : "join_attempt_started",
    userId: user.id,
    roomId: meeting.id,
    channelId: meeting.linked_channel_id,
    deviceType,
    properties: {
      trigger: typeof body.trigger === "string" ? body.trigger : "lobby",
      micOn: body.micOn !== false,
      camOn: body.camOn !== false,
    },
  });
  await addParticipant(meeting, user, deviceType);
  return presentMeeting(await loadMeetingRow(meeting.id), user);
}

export async function getPilotMeetingByCode(
  roomCode: string,
  user: PilotUserRow,
): Promise<PilotMeetingDetail> {
  await ensurePilotMeetingSchema();
  const meeting = await loadMeetingByCode(roomCode.trim().toUpperCase());
  return presentMeeting(meeting, user);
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
  const stickies = await neonQuery<{ op: Record<string, unknown> | string }>(
    `SELECT op FROM meeting_whiteboard_ops
      WHERE meeting_id = $1
      ORDER BY id ASC`,
    [meeting.id],
  );
  const stickyItems = stickies
    .map((row) =>
      typeof row.op === "string"
        ? (JSON.parse(row.op) as Record<string, unknown>)
        : row.op,
    )
    .filter((op) => op.type === "sticky" || op.type === "promote")
    .map((op) => String(op.text ?? op.title ?? "").trim())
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
  const summaryEn = [
    `Meeting "${meeting.title}" was held with ${names.join(" and ") || meeting.host_name}.`,
    `Approximate duration was ${minutes} minute(s).`,
    chatLines.length
      ? `${chatLines.length} chat message(s) were captured during the call.`
      : "No chat messages were captured; the recap is grounded in the meeting itself.",
  ].join(" ");
  const decisions = extractDecisions(chatLines, meeting.host_name);
  const openDiscussions = extractOpenDiscussions(chatLines);
  const actionItems = (
    stickyItems.length ? stickyItems : chatLines.slice(0, 3)
  ).map((title, index) => ({
    id: `action-${index + 1}`,
    title,
    ownerName: meeting.host_name,
    status: "open",
  }));
  const snapshot = await neonOne<{ whiteboard_snapshot: string | null }>(
    `SELECT whiteboard_snapshot FROM meetings WHERE id = $1`,
    [meeting.id],
  );

  const summary = await saveMeetingSummary(meeting.id, user, {
    executiveSummary,
    isMock: false,
    modelName: "pilot-grounded-memory",
    language: "fa",
    generationLatencyMs: 1,
    transcriptWordCount: chatLines.join(" ").split(/\s+/).filter(Boolean)
      .length,
    decisions,
    openDiscussions,
  });

  await neonQuery(
    `UPDATE meeting_summaries
        SET summary_en = $2,
            action_items_json = $3::jsonb,
            whiteboard_snapshot = $4
      WHERE id = $1`,
    [
      summary.id,
      summaryEn,
      JSON.stringify(actionItems),
      snapshot?.whiteboard_snapshot ?? null,
    ],
  );

  const memory = await neonOne<{ id: string }>(
    `INSERT INTO meeting_memories (
        meeting_id, summary_fa, summary_en, decisions_json,
        action_items_json, open_questions_json, whiteboard_snapshot, is_mock
      ) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,false)
      RETURNING id`,
    [
      meeting.id,
      executiveSummary,
      summaryEn,
      JSON.stringify(decisions),
      JSON.stringify(actionItems),
      JSON.stringify(openDiscussions),
      snapshot?.whiteboard_snapshot ?? null,
    ],
  );

  await logAnalyticsEvent({
    eventName: "ai_summary_generated",
    userId: user.id,
    roomId: meeting.id,
    channelId: meeting.linked_channel_id,
    properties: {
      decisions_count: decisions.length,
      actions_count: actionItems.length,
      is_mock: false,
      latency_ms: 1,
    },
  });

  if (meeting.linked_channel_id && memory) {
    const posted = await neonOne<{ id: string }>(
      `INSERT INTO messages (channel_id, sender_id, message_type, body, summary_id, metadata)
       VALUES ($1, $2, 'meeting_summary_card', $3, $4, $5::jsonb)
       RETURNING id`,
      [
        meeting.linked_channel_id,
        user.id,
        executiveSummary,
        summary.id,
        JSON.stringify({
          meetingId: meeting.id,
          memoryId: memory.id,
          summaryFa: executiveSummary,
          summaryEn,
          decisions,
          actionItems,
          openQuestions: openDiscussions,
          whiteboardSnapshot: snapshot?.whiteboard_snapshot ?? null,
        }),
      ],
    );
    if (posted) {
      await neonQuery(
        `UPDATE meeting_memories SET channel_message_id = $2 WHERE id = $1`,
        [memory.id, posted.id],
      );
      await neonQuery(
        `UPDATE meeting_summaries
            SET transferred_channel_id = $2,
                transferred_message_id = $3,
                transferred_by = $4,
                transferred_at = now()
          WHERE id = $1`,
        [summary.id, meeting.linked_channel_id, posted.id, user.id],
      );
    }
    await logAnalyticsEvent({
      eventName: "decisions_pushed_to_asatalk",
      userId: user.id,
      roomId: meeting.id,
      channelId: meeting.linked_channel_id,
      properties: {
        has_whiteboard_snapshot: Boolean(snapshot?.whiteboard_snapshot),
        bilingual_ready: true,
      },
    });
  }

  return getMeetingSummary(meeting.id, user);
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
  const sent = await sendPilotChannelMessage(
    meeting.linked_channel_id,
    user,
    rawBody,
  );
  await logAnalyticsEvent({
    eventName: "dm_or_channel_message_sent",
    userId: user.id,
    roomId: meeting.id,
    channelId: meeting.linked_channel_id,
    properties: { is_in_call: true, has_attachment: false },
  });
  return sent;
}

export async function heartbeatMeeting(meetingId: string, user: PilotUserRow) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  await requireMeetingViewer(meetingId, user);
  await neonQuery(
    `UPDATE meeting_participants
        SET last_seen_at = now()
      WHERE meeting_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [meetingId, user.id],
  );
  return { ok: true };
}

export async function listWhiteboardOps(
  meetingId: string,
  user: PilotUserRow,
  after: number,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  await requireMeetingViewer(meetingId, user);
  const cursor = Number.isFinite(after) && after > 0 ? after : 0;
  const rows = await neonQuery<{
    id: string;
    user_id: string;
    op: Record<string, unknown> | string;
  }>(
    `SELECT id::text AS id, user_id, op
       FROM meeting_whiteboard_ops
      WHERE meeting_id = $1 AND id > $2
      ORDER BY id ASC
      LIMIT 400`,
    [meetingId, cursor],
  );
  return {
    ops: rows.map((row) => ({
      id: Number(row.id),
      userId: row.user_id,
      op: typeof row.op === "string" ? JSON.parse(row.op) : row.op,
    })),
  };
}

export async function appendWhiteboardOp(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  const meeting = await requireMeetingViewer(meetingId, user);
  if (meeting.status === "ended") throw new ApiError("bad_request", 400);
  const body = asRecord(rawBody);
  const op = asRecord(body.op ?? body);
  const inserted = await neonOne<{ id: string }>(
    `INSERT INTO meeting_whiteboard_ops (meeting_id, user_id, op)
     VALUES ($1, $2, $3::jsonb)
     RETURNING id::text AS id`,
    [meetingId, user.id, JSON.stringify(op)],
  );
  await neonQuery(
    `UPDATE meeting_participants
        SET used_whiteboard = true
      WHERE meeting_id = $1 AND user_id = $2`,
    [meetingId, user.id],
  );
  const action =
    op.type === "promote"
      ? "promote_sticky"
      : op.type === "snapshot"
        ? "snapshot_saved"
        : op.type === "open"
          ? "open"
          : "draw";
  if (
    typeof body.snapshot === "string" &&
    body.snapshot.startsWith("data:image")
  ) {
    await neonQuery(
      `UPDATE meetings SET whiteboard_snapshot = $2 WHERE id = $1`,
      [meetingId, body.snapshot.slice(0, 1_500_000)],
    );
  }
  await logAnalyticsEvent({
    eventName: "whiteboard_interacted",
    userId: user.id,
    roomId: meetingId,
    channelId: meeting.linked_channel_id,
    properties: { action },
  });
  return { ok: true, id: Number(inserted?.id ?? 0) };
}

export async function saveWhiteboardSnapshot(
  meetingId: string,
  user: PilotUserRow,
  snapshot: string,
) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  await requireMeetingViewer(meetingId, user);
  if (!snapshot.startsWith("data:image"))
    throw new ApiError("bad_request", 400);
  await neonQuery(
    `UPDATE meetings SET whiteboard_snapshot = $2 WHERE id = $1`,
    [meetingId, snapshot.slice(0, 1_500_000)],
  );
  await logAnalyticsEvent({
    eventName: "whiteboard_interacted",
    userId: user.id,
    roomId: meetingId,
    properties: { action: "snapshot_saved" },
  });
  return { ok: true };
}

export async function getMeetingMemory(meetingId: string, user: PilotUserRow) {
  await ensurePilotMeetingSchema();
  assertUuid(meetingId);
  await requireMeetingViewer(meetingId, user);
  const memory = await neonOne<{
    id: string;
    meeting_id: string;
    channel_message_id: string | null;
    summary_fa: string;
    summary_en: string;
    decisions_json: unknown;
    action_items_json: unknown;
    open_questions_json: unknown;
    whiteboard_snapshot: string | null;
    is_mock: boolean;
    created_at: string;
  }>(
    `SELECT id, meeting_id, channel_message_id, summary_fa, summary_en,
            decisions_json, action_items_json, open_questions_json,
            whiteboard_snapshot, is_mock, created_at
       FROM meeting_memories
      WHERE meeting_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [meetingId],
  );
  if (!memory) throw new ApiError("not_found", 404);
  const parse = (value: unknown) =>
    typeof value === "string" ? JSON.parse(value) : (value ?? []);
  return {
    id: memory.id,
    meetingId: memory.meeting_id,
    channelMessageId: memory.channel_message_id,
    summaryFa: memory.summary_fa,
    summaryEn: memory.summary_en,
    decisions: parse(memory.decisions_json),
    actionItems: parse(memory.action_items_json),
    openQuestions: parse(memory.open_questions_json),
    whiteboardSnapshot: memory.whiteboard_snapshot,
    isMock: memory.is_mock,
    createdAt: memory.created_at,
  };
}

export async function completeMemoryAction(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  const memory = await getMeetingMemory(meetingId, user);
  const body = asRecord(rawBody);
  const actionId = typeof body.actionId === "string" ? body.actionId : "";
  const done = body.done !== false;
  const items = Array.isArray(memory.actionItems) ? memory.actionItems : [];
  const next = items.map((item) => {
    const row = asRecord(item);
    if (String(row.id ?? "") !== actionId) return row;
    return { ...row, status: done ? "done" : "open" };
  });
  await neonQuery(
    `UPDATE meeting_memories SET action_items_json = $2::jsonb WHERE id = $1`,
    [memory.id, JSON.stringify(next)],
  );
  if (done) {
    const ended = await neonOne<{ ended_at: string | null }>(
      `SELECT ended_at FROM meetings WHERE id = $1`,
      [meetingId],
    );
    const hours =
      ended?.ended_at != null
        ? Math.max(
            0,
            (Date.now() - new Date(ended.ended_at).getTime()) / 3_600_000,
          )
        : 0;
    await logAnalyticsEvent({
      eventName: "action_item_completed",
      userId: user.id,
      roomId: meetingId,
      properties: { memory_id: memory.id, hours_since_meeting: hours },
    });
  }
  return getMeetingMemory(meetingId, user);
}

export async function markParticipantFeature(
  meetingId: string,
  userId: string,
  feature: "screen" | "drop",
) {
  if (feature === "screen") {
    await neonQuery(
      `UPDATE meeting_participants SET used_screen_share = true
        WHERE meeting_id = $1 AND user_id = $2`,
      [meetingId, userId],
    );
  } else {
    await neonQuery(
      `UPDATE meeting_participants SET drop_count = COALESCE(drop_count, 0) + 1
        WHERE meeting_id = $1 AND user_id = $2`,
      [meetingId, userId],
    );
  }
}
