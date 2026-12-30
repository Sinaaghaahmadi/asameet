import { ApiError } from "@/lib/server/api";
import { neonQuery, withNeonTransaction } from "@/lib/server/neon";
import { isQaTitle } from "@/lib/server/pilot-test-flag";
import { ensurePilotV2Schema } from "@/lib/server/pilot-schema";
import { type PilotUserRow } from "@/lib/server/pilot-auth";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

export async function createPilotChannel(
  user: PilotUserRow,
  rawBody: unknown,
  options: { isTest?: boolean } = {},
) {
  await ensurePilotV2Schema();
  const body = asRecord(rawBody);
  const title =
    typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
  if (!title)
    throw new ApiError("bad_request", 400, "عنوان کانال را وارد کنید.");

  const channelId = await withNeonTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO channels (title, kind, created_by, is_test)
       VALUES ($1, 'pilot', $2, $3)
       RETURNING id`,
      [title, user.id, Boolean(options.isTest) || isQaTitle(title)],
    );
    const id = inserted.rows[0].id;
    const users = await client.query<{ id: string; role: string }>(
      `SELECT id, role FROM users`,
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
