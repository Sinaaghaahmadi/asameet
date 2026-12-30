import { ApiError } from "@/lib/server/api";
import { neonOne, neonQuery, withNeonTransaction } from "@/lib/server/neon";
import { type PilotUserRow } from "@/lib/server/pilot-auth";
import { ensureTestFlagsBackfilled } from "@/lib/server/pilot-test-flag";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertUuid(value: string, code = "bad_request"): string {
  if (!UUID_RE.test(value)) throw new ApiError(code, 400);
  return value;
}

interface MeetingRow {
  id: string;
  title: string;
  host_user_id: string;
  linked_channel_id: string | null;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  created_at: string;
}

interface SummaryRow {
  id: string;
  meeting_id: string;
  language: string;
  executive_summary: string;
  is_mock: boolean;
  generation_latency_ms: number;
  model_name: string | null;
  transcript_word_count: number | null;
  transferred_channel_id: string | null;
  transferred_message_id: string | null;
  transferred_by: string | null;
  transferred_at: string | null;
  created_at: string;
}

interface ItemRow {
  id: string;
  item_kind: "decision" | "open_discussion";
  position: number;
  title: string;
  owner_name: string | null;
  owner_user_id: string | null;
  due_or_condition: string | null;
  status: string;
}

export interface SummaryItemInput {
  title: string;
  ownerName?: string | null;
  ownerUserId?: string | null;
  dueOrCondition?: string | null;
  status?: string | null;
}

function pickString(
  body: Record<string, unknown>,
  ...keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "string") return value;
  }
  return undefined;
}

function pickNumber(
  body: Record<string, unknown>,
  ...keys: string[]
): number | undefined {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (
      typeof value === "string" &&
      value.trim() &&
      Number.isFinite(Number(value))
    ) {
      return Number(value);
    }
  }
  return undefined;
}

function pickBoolean(
  body: Record<string, unknown>,
  ...keys: string[]
): boolean | undefined {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "boolean") return value;
  }
  return undefined;
}

function asItemList(value: unknown): SummaryItemInput[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    const item = (entry ?? {}) as Record<string, unknown>;
    return {
      title: String(item.title ?? item.text ?? "").trim(),
      ownerName:
        typeof item.ownerName === "string"
          ? item.ownerName
          : typeof item.owner_name === "string"
            ? item.owner_name
            : null,
      ownerUserId:
        typeof item.ownerUserId === "string"
          ? item.ownerUserId
          : typeof item.owner_user_id === "string"
            ? item.owner_user_id
            : null,
      dueOrCondition:
        typeof item.dueOrCondition === "string"
          ? item.dueOrCondition
          : typeof item.due_or_condition === "string"
            ? item.due_or_condition
            : null,
      status: typeof item.status === "string" ? item.status : null,
    };
  });
}

async function requireMeetingAccess(
  meetingId: string,
  userId: string,
): Promise<MeetingRow> {
  const meeting = await neonOne<MeetingRow>(
    `SELECT id, title, host_user_id, linked_channel_id, status,
            started_at, ended_at, duration_seconds, created_at
       FROM meetings WHERE id = $1`,
    [meetingId],
  );
  if (!meeting) throw new ApiError("not_found", 404);
  if (meeting.host_user_id === userId) return meeting;
  const participant = await neonOne<{ id: string }>(
    `SELECT id FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2 LIMIT 1`,
    [meetingId, userId],
  );
  if (!participant) throw new ApiError("forbidden", 403);
  return meeting;
}

function presentItem(item: ItemRow) {
  return {
    id: item.id,
    title: item.title,
    ownerName: item.owner_name,
    ownerUserId: item.owner_user_id,
    dueOrCondition: item.due_or_condition,
    status: item.status,
    position: item.position,
  };
}

async function loadSummaryPayload(meetingId: string) {
  const summary = await neonOne<SummaryRow>(
    `SELECT id, meeting_id, language, executive_summary, is_mock,
            generation_latency_ms, model_name, transcript_word_count,
            transferred_channel_id, transferred_message_id, transferred_by,
            transferred_at, created_at
       FROM meeting_summaries
      WHERE meeting_id = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [meetingId],
  );
  if (!summary) throw new ApiError("not_found", 404);
  const items = await neonQuery<ItemRow>(
    `SELECT id, item_kind, position, title, owner_name, owner_user_id,
            due_or_condition, status
       FROM meeting_summary_items
      WHERE summary_id = $1
      ORDER BY item_kind, position`,
    [summary.id],
  );
  const meeting = await neonOne<MeetingRow>(
    `SELECT id, title, host_user_id, linked_channel_id, status,
            started_at, ended_at, duration_seconds, created_at
       FROM meetings WHERE id = $1`,
    [meetingId],
  );
  const participants = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT user_id)::text AS count
       FROM meeting_participants
      WHERE meeting_id = $1`,
    [meetingId],
  );
  return {
    id: summary.id,
    meetingId: summary.meeting_id,
    language: summary.language,
    executiveSummary: summary.executive_summary,
    isMock: summary.is_mock,
    generationLatencyMs: summary.generation_latency_ms,
    modelName: summary.model_name,
    transcriptWordCount: summary.transcript_word_count,
    createdAt: summary.created_at,
    meeting: meeting
      ? {
          id: meeting.id,
          title: meeting.title,
          status: meeting.status,
          startedAt: meeting.started_at,
          endedAt: meeting.ended_at,
          durationSeconds: meeting.duration_seconds,
          participantCount: Number(participants?.count ?? 0),
          linkedChannelId: meeting.linked_channel_id,
          createdAt: meeting.created_at,
        }
      : null,
    decisions: items
      .filter((item) => item.item_kind === "decision")
      .map(presentItem),
    openDiscussions: items
      .filter((item) => item.item_kind === "open_discussion")
      .map(presentItem),
    transfer: {
      transferred: Boolean(summary.transferred_at),
      channelId: summary.transferred_channel_id,
      messageId: summary.transferred_message_id,
      transferredBy: summary.transferred_by,
      transferredAt: summary.transferred_at,
    },
  };
}

export async function listPilotMeetings(
  user: PilotUserRow,
  options: { includeTest?: boolean } = {},
) {
  await ensureTestFlagsBackfilled();
  const rows = await neonQuery<{
    id: string;
    title: string;
    status: string;
    started_at: string | null;
    ended_at: string | null;
    duration_seconds: number | null;
    linked_channel_id: string | null;
    created_at: string;
    participant_count: string;
    summary_id: string | null;
    room_code: string;
    host_user_id: string;
    title_en: string | null;
    is_test: boolean;
  }>(
    `SELECT m.id, m.title, m.title_en, m.is_test, m.status, m.started_at, m.ended_at, m.duration_seconds,
            m.linked_channel_id, m.created_at, m.room_code, m.host_user_id,
            COUNT(DISTINCT p.user_id)::text AS participant_count,
            (
              SELECT s.id FROM meeting_summaries s
               WHERE s.meeting_id = m.id
               ORDER BY s.created_at DESC
               LIMIT 1
            ) AS summary_id
       FROM meetings m
       LEFT JOIN meeting_participants p ON p.meeting_id = m.id
      WHERE (
              m.host_user_id = $1
              OR m.status IN ('live', 'scheduled')
              OR EXISTS (
                   SELECT 1 FROM meeting_participants mp
                    WHERE mp.meeting_id = m.id AND mp.user_id = $1
                 )
            )
        AND ($2::boolean OR m.is_test = false)
      GROUP BY m.id
      ORDER BY COALESCE(m.ended_at, m.started_at, m.created_at) DESC`,
    [user.id, Boolean(options.includeTest)],
  );
  return {
    meetings: rows.map((row) => ({
      id: row.id,
      title: row.title,
      titleEn: row.title_en,
      isTest: row.is_test,
      status: row.status,
      startedAt: row.started_at,
      endedAt: row.ended_at,
      durationSeconds: row.duration_seconds,
      linkedChannelId: row.linked_channel_id,
      createdAt: row.created_at,
      participantCount: Number(row.participant_count ?? 0),
      summaryId: row.summary_id,
      roomCode: row.room_code,
      joinPath: `/meet/${encodeURIComponent(row.room_code)}`,
      hostUserId: row.host_user_id,
    })),
  };
}

export async function listPilotChannels(
  user: PilotUserRow,
  options: { includeTest?: boolean } = {},
) {
  await ensureTestFlagsBackfilled();
  const rows = await neonQuery<{
    id: string;
    title: string;
    title_en: string | null;
    kind: string;
    slug: string | null;
    created_at: string;
    is_test: boolean;
    last_body: string | null;
    last_type: string | null;
    last_sender: string | null;
    last_at: string | null;
  }>(
    `SELECT c.id, c.title, c.title_en, c.kind, c.slug, c.created_at, c.is_test,
            lm.body AS last_body, lm.message_type AS last_type,
            lu.display_name AS last_sender, lm.created_at AS last_at
       FROM channels c
       JOIN channel_members m ON m.channel_id = c.id
       LEFT JOIN LATERAL (
         SELECT ms.body, ms.message_type, ms.sender_id, ms.created_at
           FROM messages ms
          WHERE ms.channel_id = c.id
          ORDER BY (ms.message_type = 'system') ASC, ms.created_at DESC
          LIMIT 1
       ) lm ON true
       LEFT JOIN users lu ON lu.id = lm.sender_id
      WHERE m.user_id = $1
        AND ($2::boolean OR c.is_test = false)
      ORDER BY COALESCE(lm.created_at, c.created_at) DESC`,
    [user.id, Boolean(options.includeTest)],
  );
  return {
    channels: rows.map((row) => ({
      id: row.id,
      title: row.title,
      titleEn: row.title_en,
      kind: row.kind,
      slug: row.slug,
      createdAt: row.created_at,
      isTest: row.is_test,
      lastMessage: row.last_body
        ? {
            body: row.last_body,
            type: row.last_type,
            senderName: row.last_sender,
            createdAt: row.last_at,
          }
        : null,
    })),
  };
}

export async function listPilotChannelMessages(
  channelId: string,
  user: PilotUserRow,
) {
  assertUuid(channelId);
  const member = await neonOne<{ user_id: string }>(
    `SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
    [channelId, user.id],
  );
  if (!member) throw new ApiError("forbidden", 403);
  const channel = await neonOne<{ id: string; title: string; kind: string }>(
    `SELECT id, title, kind FROM channels WHERE id = $1`,
    [channelId],
  );
  if (!channel) throw new ApiError("not_found", 404);
  const rows = await neonQuery<{
    id: string;
    channel_id: string;
    sender_id: string | null;
    sender_name: string | null;
    message_type: string;
    body: string;
    summary_id: string | null;
    metadata: Record<string, unknown> | string;
    created_at: string;
    summary_meeting_id: string | null;
  }>(
    `SELECT m.id, m.channel_id, m.sender_id, u.display_name AS sender_name,
            m.message_type, m.body, m.summary_id, m.metadata, m.created_at, sm.meeting_id AS summary_meeting_id
       FROM messages m
       LEFT JOIN users u ON u.id = m.sender_id
       LEFT JOIN meeting_summaries sm ON sm.id = m.summary_id
      WHERE m.channel_id = $1
      ORDER BY m.created_at ASC`,
    [channelId],
  );
  return {
    channel: { id: channel.id, title: channel.title, kind: channel.kind },
    messages: rows.map((row) => ({
      id: row.id,
      channelId: row.channel_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      messageType: row.message_type,
      meetingId: row.summary_meeting_id ?? null,
      body: row.body,
      summaryId: row.summary_id,
      metadata:
        typeof row.metadata === "string"
          ? (JSON.parse(row.metadata) as Record<string, unknown>)
          : (row.metadata ?? {}),
      createdAt: row.created_at,
    })),
  };
}

export async function sendPilotChannelMessage(
  channelId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  assertUuid(channelId);
  const member = await neonOne<{ user_id: string }>(
    `SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
    [channelId, user.id],
  );
  if (!member) throw new ApiError("forbidden", 403);
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (!text) throw new ApiError("bad_request", 400, "متن پیام را وارد کنید.");
  const inserted = await neonOne<{
    id: string;
    channel_id: string;
    sender_id: string | null;
    message_type: string;
    body: string;
    summary_id: string | null;
    metadata: Record<string, unknown> | string;
    created_at: string;
  }>(
    `INSERT INTO messages (channel_id, sender_id, message_type, body, metadata)
     VALUES ($1, $2, 'text', $3, '{}'::jsonb)
     RETURNING id, channel_id, sender_id, message_type, body, summary_id, metadata, created_at`,
    [channelId, user.id, text.slice(0, 4000)],
  );
  if (!inserted) throw new ApiError("pilot_unavailable", 503);
  await neonQuery(
    `INSERT INTO pilot_kpi_events (event_name, user_id, payload)
     VALUES ('dm_sent', $1, $2::jsonb)`,
    [user.id, JSON.stringify({ channelId, messageId: inserted.id })],
  ).catch(() => undefined);
  const { logAnalyticsEvent } = await import("@/lib/server/pilot-analytics");
  await logAnalyticsEvent({
    eventName: "dm_or_channel_message_sent",
    userId: user.id,
    channelId,
    properties: { is_in_call: false, has_attachment: false },
  });
  return {
    message: {
      id: inserted.id,
      channelId: inserted.channel_id,
      senderId: inserted.sender_id,
      senderName: user.display_name,
      messageType: inserted.message_type,
      body: inserted.body,
      summaryId: inserted.summary_id,
      metadata:
        typeof inserted.metadata === "string"
          ? (JSON.parse(inserted.metadata) as Record<string, unknown>)
          : (inserted.metadata ?? {}),
      createdAt: inserted.created_at,
    },
  };
}

export async function reportMeetingIssue(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  assertUuid(meetingId);
  await requireMeetingAccess(meetingId, user.id);
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const note =
    typeof body.note === "string" ? body.note.trim().slice(0, 2000) : "";
  await neonQuery(
    `INSERT INTO pilot_kpi_events (event_name, user_id, meeting_id, payload)
     VALUES ('audio_or_summary_issue_reported', $1, $2, $3::jsonb)`,
    [user.id, meetingId, JSON.stringify({ note })],
  );
  return { ok: true };
}

export async function getMeetingSummary(meetingId: string, user: PilotUserRow) {
  assertUuid(meetingId);
  await requireMeetingAccess(meetingId, user.id);
  return loadSummaryPayload(meetingId);
}

export async function saveMeetingSummary(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  assertUuid(meetingId);
  await requireMeetingAccess(meetingId, user.id);
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const executiveSummary = pickString(
    body,
    "executiveSummary",
    "executive_summary",
  )?.trim();
  if (!executiveSummary) throw new ApiError("bad_request", 400);

  const decisions = asItemList(body.decisions);
  const openDiscussions = asItemList(
    body.openDiscussions ?? body.open_discussions,
  );
  if (Array.isArray(body.items)) {
    for (const entry of body.items) {
      const item = (entry ?? {}) as Record<string, unknown>;
      const kind = String(item.item_kind ?? item.itemKind ?? "");
      const parsed = asItemList([item])[0];
      if (kind === "decision") decisions.push(parsed);
      else if (kind === "open_discussion") openDiscussions.push(parsed);
    }
  }

  for (const decision of decisions) {
    if (!decision.title) throw new ApiError("bad_request", 400);
    if (!decision.ownerName?.trim()) {
      throw new ApiError(
        "bad_request",
        400,
        "هر تصمیم باید مسئول مشخص داشته باشد.",
      );
    }
    if (decision.ownerUserId) assertUuid(decision.ownerUserId);
  }
  for (const discussion of openDiscussions) {
    if (!discussion.title) throw new ApiError("bad_request", 400);
  }

  const generationLatencyMs = Math.max(
    0,
    Math.round(
      pickNumber(body, "generationLatencyMs", "generation_latency_ms") ?? 0,
    ),
  );
  const isMock = pickBoolean(body, "isMock", "is_mock") ?? false;
  const modelName = pickString(body, "modelName", "model_name") ?? null;
  const language = pickString(body, "language") ?? "fa";
  const transcriptWordCount = pickNumber(
    body,
    "transcriptWordCount",
    "transcript_word_count",
  );

  const summaryId = await withNeonTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO meeting_summaries (
          meeting_id, language, executive_summary, is_mock,
          generation_latency_ms, model_name, transcript_word_count
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id`,
      [
        meetingId,
        language,
        executiveSummary,
        isMock,
        generationLatencyMs,
        modelName,
        transcriptWordCount ?? null,
      ],
    );
    const id = inserted.rows[0].id;
    let position = 1;
    for (const decision of decisions) {
      await client.query(
        `INSERT INTO meeting_summary_items (
            summary_id, item_kind, position, title, owner_name,
            owner_user_id, due_or_condition, status
          ) VALUES ($1, 'decision', $2, $3, $4, $5, $6, $7)`,
        [
          id,
          position,
          decision.title,
          decision.ownerName!.trim(),
          decision.ownerUserId,
          decision.dueOrCondition?.trim() || null,
          decision.status === "in_progress" || decision.status === "done"
            ? decision.status
            : "confirmed",
        ],
      );
      position += 1;
    }
    position = 1;
    for (const discussion of openDiscussions) {
      await client.query(
        `INSERT INTO meeting_summary_items (
            summary_id, item_kind, position, title, owner_name,
            owner_user_id, due_or_condition, status
          ) VALUES ($1, 'open_discussion', $2, $3, $4, $5, $6, 'open')`,
        [
          id,
          position,
          discussion.title,
          discussion.ownerName?.trim() || null,
          discussion.ownerUserId,
          discussion.dueOrCondition?.trim() || null,
        ],
      );
      position += 1;
    }
    await client.query(
      `INSERT INTO pilot_kpi_events (event_name, user_id, meeting_id, latency_ms, payload)
       VALUES ('ai_summary_generated', $1, $2, $3, $4::jsonb)`,
      [
        user.id,
        meetingId,
        generationLatencyMs,
        JSON.stringify({
          summaryId: id,
          isMock,
          modelName,
          decisionCount: decisions.length,
          openDiscussionCount: openDiscussions.length,
        }),
      ],
    );
    return id;
  });

  return loadSummaryPayload(meetingId);
}

function summaryCardBody(
  meetingTitle: string,
  summary: Awaited<ReturnType<typeof loadSummaryPayload>>,
): string {
  const decisions = summary.decisions
    .map((item, index) => {
      const due = item.dueOrCondition ? ` — ${item.dueOrCondition}` : "";
      return `${index + 1}. ${item.title} (مسئول: ${item.ownerName}${due})`;
    })
    .join("\n");
  const open = summary.openDiscussions
    .map((item, index) => `${index + 1}. ${item.title}`)
    .join("\n");
  return [
    `کارت خلاصه جلسه: ${meetingTitle}`,
    "",
    summary.executiveSummary,
    "",
    "تصمیم‌ها:",
    decisions || "—",
    "",
    "موضوعات باز:",
    open || "—",
  ].join("\n");
}

export async function transferMeetingSummary(
  meetingId: string,
  user: PilotUserRow,
  rawBody: unknown,
) {
  assertUuid(meetingId);
  const meeting = await requireMeetingAccess(meetingId, user.id);
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const requestedChannel =
    pickString(body, "channelId", "channel_id") ?? meeting.linked_channel_id;
  if (!requestedChannel) throw new ApiError("bad_request", 400);
  assertUuid(requestedChannel);

  const member = await neonOne<{ user_id: string }>(
    `SELECT user_id FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
    [requestedChannel, user.id],
  );
  if (!member) throw new ApiError("forbidden", 403);

  const current = await loadSummaryPayload(meetingId);
  if (current.transfer.transferred) {
    if (current.transfer.channelId === requestedChannel) return current;
    throw new ApiError("already_transferred", 409);
  }

  await withNeonTransaction(async (client) => {
    const locked = await client.query<SummaryRow>(
      `SELECT id, meeting_id, language, executive_summary, is_mock,
              generation_latency_ms, model_name, transcript_word_count,
              transferred_channel_id, transferred_message_id, transferred_by,
              transferred_at, created_at
         FROM meeting_summaries
        WHERE id = $1
        FOR UPDATE`,
      [current.id],
    );
    const summary = locked.rows[0];
    if (!summary) throw new ApiError("not_found", 404);
    if (summary.transferred_at) {
      throw new ApiError("already_transferred", 409);
    }

    // Idempotent publish: reuse an existing summary card for this meeting
    // (in the requested channel first) instead of inserting a duplicate.
    const existingCard = await client.query<{ id: string; channel_id: string }>(
      `SELECT id, channel_id FROM messages
        WHERE message_type = 'meeting_summary_card'
          AND (summary_id = $1 OR metadata->>'meetingId' = $2)
        ORDER BY (channel_id = $3) DESC, created_at ASC
        LIMIT 1`,
      [summary.id, meetingId, requestedChannel],
    );
    const inserted = existingCard.rows[0]
      ? existingCard
      : await client.query<{ id: string }>(
      `INSERT INTO messages (channel_id, sender_id, message_type, body, summary_id, metadata)
       VALUES ($1, $2, 'meeting_summary_card', $3, $4, $5::jsonb)
       RETURNING id`,
      [
        requestedChannel,
        user.id,
        summaryCardBody(meeting.title, current),
        summary.id,
        JSON.stringify({
          meetingId,
          summaryId: summary.id,
          executiveSummary: current.executiveSummary,
          decisions: current.decisions,
          openDiscussions: current.openDiscussions,
        }),
      ],
    );
    const messageId = inserted.rows[0].id;
    await client.query(
      `UPDATE meeting_summaries
          SET transferred_channel_id = $2,
              transferred_message_id = $3,
              transferred_by = $4,
              transferred_at = now()
        WHERE id = $1`,
      [
        summary.id,
        existingCard.rows[0]?.channel_id ?? requestedChannel,
        messageId,
        user.id,
      ],
    );
    await client.query(
      `INSERT INTO pilot_kpi_events (event_name, user_id, meeting_id, payload)
       VALUES ('decisions_pushed_to_asatalk', $1, $2, $3::jsonb)`,
      [
        user.id,
        meetingId,
        JSON.stringify({
          summaryId: summary.id,
          channelId: requestedChannel,
          messageId,
        }),
      ],
    );
  });

  return loadSummaryPayload(meetingId);
}
