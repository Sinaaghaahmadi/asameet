import { ApiError } from "@/lib/server/api";
import { neonOne, neonQuery, withNeonTransaction } from "@/lib/server/neon";
import { type PilotUserRow } from "@/lib/server/pilot-auth";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertUuid(value: string, code = "bad_request"): string {
  if (!UUID_RE.test(value)) throw new ApiError(code, 400);
  return value;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

export async function createPilotChannel(user: PilotUserRow, rawBody: unknown) {
  if (user.role !== "owner") throw new ApiError("forbidden", 403);
  const body = asRecord(rawBody);
  const title =
    typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
  if (!title)
    throw new ApiError("bad_request", 400, "عنوان کانال را وارد کنید.");

  const channelId = await withNeonTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO channels (title, kind, created_by)
       VALUES ($1, 'pilot', $2)
       RETURNING id`,
      [title, user.id],
    );
    const id = inserted.rows[0].id;
    const users = await client.query<{ id: string; role: string }>(
      `SELECT u.id, u.role FROM users u
       JOIN pilot_invites i ON i.id = u.invite_id AND i.email = u.email
       WHERE i.status IN ('active', 'accepted') AND i.revoked_at IS NULL
         AND (i.expires_at IS NULL OR i.expires_at > now())`,
    );
    for (const member of users.rows) {
      await client.query(
        `INSERT INTO channel_members (channel_id, user_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (channel_id, user_id) DO NOTHING`,
        [id, member.id, member.id === user.id ? "owner" : "member"],
      );
    }
    await client.query(
      `INSERT INTO messages (channel_id, sender_id, message_type, body, metadata)
       VALUES ($1, $2, 'system', $3, '{}'::jsonb)`,
      [id, user.id, `${user.display_name} کانال «${title}» را ساخت.`],
    );
    return id;
  });

  const channel = await neonQuery<{
    id: string;
    title: string;
    kind: string;
    slug: string | null;
    created_at: string;
  }>(`SELECT id, title, kind, slug, created_at FROM channels WHERE id = $1`, [
    channelId,
  ]);
  return {
    channel: {
      id: channel[0].id,
      title: channel[0].title,
      kind: channel[0].kind,
      slug: channel[0].slug,
      createdAt: channel[0].created_at,
    },
  };
}

export async function listPilotChannels(user: PilotUserRow) {
  const rows = await neonQuery<{
    id: string;
    title: string;
    kind: string;
    slug: string | null;
    created_at: string;
  }>(
    `SELECT c.id, c.title, c.kind, c.slug, c.created_at
       FROM channels c
       JOIN channel_members m ON m.channel_id = c.id
      WHERE m.user_id = $1
      ORDER BY c.created_at DESC`,
    [user.id],
  );
  return {
    channels: rows.map((row) => ({
      id: row.id,
      title: row.title,
      kind: row.kind,
      slug: row.slug,
      createdAt: row.created_at,
    })),
  };
}

export async function listPilotChannelMessages(
  channelId: string,
  user: PilotUserRow,
  before: string | null = null,
) {
  if (before !== null) assertUuid(before);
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
  }>(
    `SELECT m.id, m.channel_id, m.sender_id, u.display_name AS sender_name,
            m.message_type, m.body, m.summary_id, m.metadata, m.created_at
       FROM messages m
       LEFT JOIN users u ON u.id = m.sender_id
       JOIN channel_members cm ON cm.channel_id = m.channel_id AND cm.user_id = $2
      WHERE m.channel_id = $1
        AND ($3::uuid IS NULL OR (m.created_at, m.id) < (
          SELECT prev.created_at, prev.id FROM messages prev
          WHERE prev.channel_id = $1 AND prev.id = $3::uuid
        ))
      ORDER BY m.created_at DESC, m.id DESC LIMIT 101`,
    [channelId, user.id, before],
  );
  return {
    channel: { id: channel.id, title: channel.title, kind: channel.kind },
    nextBefore: rows.length > 100 ? rows[99].id : null,
    messages: rows.slice(0, 100).reverse().map((row) => ({
      id: row.id,
      channelId: row.channel_id,
      senderId: row.sender_id,
      senderName: row.sender_name,
      messageType: row.message_type,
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
  if (text.length > 4000) throw new ApiError("bad_request", 400, "پیام باید حداکثر ۴۰۰۰ نویسه باشد.");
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
     SELECT channel_id, user_id, 'text', $3, '{}'::jsonb FROM channel_members
     WHERE channel_id = $1 AND user_id = $2
     RETURNING id, channel_id, sender_id, message_type, body, summary_id, metadata, created_at`,
    [channelId, user.id, text],
  );
  if (!inserted) throw new ApiError("forbidden", 403);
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
  }).catch(() => undefined);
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

