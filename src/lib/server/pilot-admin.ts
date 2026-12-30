import { ApiError } from "@/lib/server/api";
import { neonOne, neonQuery } from "@/lib/server/neon";
import { type PilotUserRow } from "@/lib/server/pilot-auth";
import { periodStart } from "@/lib/server/pilot-analytics";
import { ensurePilotV2Schema } from "@/lib/server/pilot-schema";
import { endPilotMeeting } from "@/lib/server/pilot-meetings";

const OWNER_EMAIL = "sinaaghaahmadi@gmail.com";

export function isPilotAdmin(user: PilotUserRow): boolean {
  return (
    user.role === "owner" || user.email.trim().toLowerCase() === OWNER_EMAIL
  );
}

export async function requirePilotAdmin(
  user: PilotUserRow,
): Promise<PilotUserRow> {
  if (!isPilotAdmin(user)) throw new ApiError("forbidden", 403);
  await ensurePilotV2Schema();
  return user;
}

function sinceClause(
  period: string,
  column = "created_at",
): {
  sql: string;
  params: unknown[];
} {
  const start = periodStart(period);
  if (!start) return { sql: "TRUE", params: [] };
  return { sql: `${column} >= $1`, params: [start.toISOString()] };
}

async function countEvents(eventName: string, period: string): Promise<number> {
  const start = periodStart(period);
  const row = start
    ? await neonOne<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM analytics_events
          WHERE event_name = $1 AND created_at >= $2`,
        [eventName, start.toISOString()],
      )
    : await neonOne<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM analytics_events WHERE event_name = $1`,
        [eventName],
      );
  return Number(row?.count ?? 0);
}

async function distinctUsers(period: string): Promise<number> {
  const start = periodStart(period);
  const row = start
    ? await neonOne<{ count: string }>(
        `SELECT COUNT(DISTINCT user_id)::text AS count
           FROM analytics_events
          WHERE user_id IS NOT NULL AND created_at >= $1`,
        [start.toISOString()],
      )
    : await neonOne<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM users`,
      );
  return Number(row?.count ?? 0);
}

export async function getAdminPulse(period: string) {
  await ensurePilotV2Schema();
  const users = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM users`,
  );
  const newUsers = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM users WHERE created_at >= now() - interval '7 days'`,
  );
  const dau = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT user_id)::text AS count FROM analytics_events
      WHERE user_id IS NOT NULL AND created_at >= now() - interval '1 day'`,
  );
  const wau = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT user_id)::text AS count FROM analytics_events
      WHERE user_id IS NOT NULL AND created_at >= now() - interval '7 days'`,
  );
  const mau = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT user_id)::text AS count FROM analytics_events
      WHERE user_id IS NOT NULL AND created_at >= now() - interval '30 days'`,
  );
  const live = await neonOne<{ rooms: string; participants: string }>(
    `SELECT COUNT(*)::text AS rooms,
            COALESCE(SUM(active_count), 0)::text AS participants
       FROM (
         SELECT m.id, COUNT(p.id) FILTER (WHERE p.left_at IS NULL) AS active_count
           FROM meetings m
           LEFT JOIN meeting_participants p ON p.meeting_id = m.id
          WHERE m.status = 'live'
          GROUP BY m.id
       ) live_rooms`,
  );
  const meetings7d = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM meetings
      WHERE created_at >= now() - interval '7 days'`,
  );
  const wadm = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count
       FROM meetings m
      WHERE m.status = 'ended'
        AND COALESCE(m.duration_seconds, 0) >= 300
        AND (
          SELECT COUNT(DISTINCT user_id) FROM meeting_participants p
           WHERE p.meeting_id = m.id
        ) >= 2
        AND (
          EXISTS (
            SELECT 1 FROM meeting_summaries s
            JOIN meeting_summary_items i ON i.summary_id = s.id
            WHERE s.meeting_id = m.id AND i.item_kind = 'decision'
          )
          OR m.whiteboard_snapshot IS NOT NULL
        )
        AND m.ended_at >= date_trunc('week', now())`,
  );
  const guestsJoined = await countEvents("participant_joined", period);
  const verified = await countEvents("email_auth_verified", period);
  const dauN = Number(dau?.count ?? 0);
  const mauN = Number(mau?.count ?? 0);
  const series = await neonQuery<{
    day: string;
    users: string;
    meetings: string;
  }>(
    `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
            COALESCE(u.users, 0)::text AS users,
            COALESCE(m.meetings, 0)::text AS meetings
       FROM generate_series(
              (now() - interval '29 days')::date,
              now()::date,
              interval '1 day'
            ) AS d(day)
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(DISTINCT user_id) AS users
           FROM analytics_events
          WHERE user_id IS NOT NULL
          GROUP BY 1
       ) u ON u.day = d.day
       LEFT JOIN (
         SELECT created_at::date AS day, COUNT(*) AS meetings
           FROM meetings
          GROUP BY 1
       ) m ON m.day = d.day
      ORDER BY d.day`,
  );
  const feed = await neonQuery<{
    id: string;
    event_name: string;
    created_at: string;
    user_id: string | null;
    room_id: string | null;
  }>(
    `SELECT id, event_name, created_at, user_id, room_id
       FROM analytics_events
      ORDER BY created_at DESC
      LIMIT 20`,
  );
  return {
    period,
    kpis: {
      totalUsers: Number(users?.count ?? 0),
      newUsers7d: Number(newUsers?.count ?? 0),
      dau: dauN,
      wau: Number(wau?.count ?? 0),
      mau: mauN,
      stickiness: mauN > 0 ? Math.round((dauN / mauN) * 1000) / 10 : 0,
      liveRooms: Number(live?.rooms ?? 0),
      liveParticipants: Number(live?.participants ?? 0),
      meetings7d: Number(meetings7d?.count ?? 0),
      wadm: Number(wadm?.count ?? 0),
      guestToUserRate:
        guestsJoined > 0
          ? Math.round((verified / guestsJoined) * 1000) / 10
          : 0,
      viralKFactor: 0,
      activeUsersInPeriod: await distinctUsers(period),
    },
    series: series.map((row) => ({
      day: row.day,
      users: Number(row.users),
      meetings: Number(row.meetings),
    })),
    feed: feed.map((row) => ({
      id: row.id,
      eventName: row.event_name,
      createdAt: row.created_at,
      userId: row.user_id,
      roomId: row.room_id,
    })),
  };
}

export async function getAdminFunnel(period: string) {
  await ensurePilotV2Schema();
  const stages = [
    "landing_or_invite_viewed",
    "email_auth_requested",
    "email_auth_verified",
    "first_workspace_action",
    "first_decisive_meeting",
    "returned_d7",
  ] as const;
  const counts: Record<string, number> = {};
  counts.landing_or_invite_viewed = await countEvents(
    "landing_or_invite_viewed",
    period,
  );
  counts.email_auth_requested = await countEvents(
    "email_auth_requested",
    period,
  );
  counts.email_auth_verified = await countEvents("email_auth_verified", period);

  const start = periodStart(period);
  const activated = start
    ? await neonOne<{ count: string }>(
        `SELECT COUNT(DISTINCT user_id)::text AS count FROM analytics_events
          WHERE event_name IN ('dm_or_channel_message_sent', 'participant_joined')
            AND user_id IS NOT NULL AND created_at >= $1`,
        [start.toISOString()],
      )
    : await neonOne<{ count: string }>(
        `SELECT COUNT(DISTINCT user_id)::text AS count FROM analytics_events
          WHERE event_name IN ('dm_or_channel_message_sent', 'participant_joined')
            AND user_id IS NOT NULL`,
      );
  counts.first_workspace_action = Number(activated?.count ?? 0);

  const decisive = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT m.host_user_id)::text AS count
       FROM meetings m
       JOIN meeting_memories mem ON mem.meeting_id = m.id
      WHERE mem.is_mock = false`,
  );
  counts.first_decisive_meeting = Number(decisive?.count ?? 0);

  const returned = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM users u
      WHERE u.created_at <= now() - interval '7 days'
        AND EXISTS (
          SELECT 1 FROM analytics_events e
           WHERE e.user_id = u.id
             AND e.created_at >= u.created_at + interval '7 days'
        )`,
  );
  counts.returned_d7 = Number(returned?.count ?? 0);

  const funnel = stages.map((name, index) => {
    const count = counts[name] ?? 0;
    const prev = index === 0 ? count : (counts[stages[index - 1]] ?? 0);
    const dropOff =
      prev > 0 ? Math.round(((prev - count) / prev) * 1000) / 10 : 0;
    return { name, count, dropOff };
  });

  const startSql = sinceClause(period, "e.created_at");
  const attribution = await neonQuery<{
    utm_source: string;
    utm_medium: string;
    utm_campaign: string;
    visitors: string;
    signups: string;
    activated: string;
  }>(
    `SELECT COALESCE(NULLIF(e.utm_source, ''), 'direct') AS utm_source,
            COALESCE(NULLIF(e.utm_medium, ''), 'none') AS utm_medium,
            COALESCE(NULLIF(e.utm_campaign, ''), 'none') AS utm_campaign,
            COUNT(*) FILTER (WHERE e.event_name = 'landing_or_invite_viewed')::text AS visitors,
            COUNT(*) FILTER (WHERE e.event_name = 'email_auth_verified')::text AS signups,
            COUNT(*) FILTER (WHERE e.event_name IN ('dm_or_channel_message_sent', 'participant_joined'))::text AS activated
       FROM analytics_events e
      WHERE ${startSql.sql}
      GROUP BY 1, 2, 3
      ORDER BY visitors DESC, signups DESC`,
    startSql.params,
  );

  return {
    period,
    funnel,
    attribution: attribution.map((row) => {
      const visitors = Number(row.visitors);
      const activatedCount = Number(row.activated);
      return {
        utmSource: row.utm_source,
        utmMedium: row.utm_medium,
        utmCampaign: row.utm_campaign,
        visitors,
        signups: Number(row.signups),
        activated: activatedCount,
        activationRate:
          visitors > 0
            ? Math.round((activatedCount / visitors) * 1000) / 10
            : 0,
      };
    }),
    guestLoop: {
      linksCreated: await countEvents("meeting_started", period),
      guestsJoined: await countEvents("participant_joined", period),
      converted: await countEvents("email_auth_verified", period),
    },
  };
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
  );
  return sorted[idx];
}

export async function getAdminQuality(period: string) {
  await ensurePilotV2Schema();
  const joinAttempts = await countEvents("join_attempt_started", period);
  const joins = await countEvents("participant_joined", period);
  const rejoinAttempts = await countEvents(
    "participant_rejoin_attempted",
    period,
  );
  const rejoinSuccess = await countEvents(
    "participant_rejoined_success",
    period,
  );
  const start = periodStart(period);
  const joinTimes = await neonQuery<{ ms: string }>(
    start
      ? `SELECT COALESCE(properties_json->>'time_to_join_ms', properties_json->>'timeToJoinMs') AS ms
           FROM analytics_events
          WHERE event_name = 'participant_joined' AND created_at >= $1`
      : `SELECT COALESCE(properties_json->>'time_to_join_ms', properties_json->>'timeToJoinMs') AS ms
           FROM analytics_events
          WHERE event_name = 'participant_joined'`,
    start ? [start.toISOString()] : [],
  );
  const times = joinTimes
    .map((row) => Number(row.ms))
    .filter((value) => Number.isFinite(value) && value >= 0);
  const drops = await neonOne<{ dropped: string; total: string }>(
    `SELECT COUNT(*) FILTER (WHERE drop_count > 0)::text AS dropped,
            COUNT(*)::text AS total
       FROM meeting_participants`,
  );
  const duration = await neonOne<{ avg: string; median: string; maxc: string }>(
    `SELECT COALESCE(AVG(duration_seconds), 0)::text AS avg,
            COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY duration_seconds), 0)::text AS median,
            COALESCE(MAX(max_concurrent_users), 0)::text AS maxc
       FROM meetings
      WHERE status = 'ended'`,
  );
  const meetings = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM meetings`,
  );
  const meetingCount = Number(meetings?.count ?? 0);
  async function adoption(eventName: string) {
    const row = await neonOne<{ count: string }>(
      `SELECT COUNT(DISTINCT room_id)::text AS count
         FROM analytics_events
        WHERE event_name = $1 AND room_id IS NOT NULL`,
      [eventName],
    );
    const used = Number(row?.count ?? 0);
    return meetingCount > 0 ? Math.round((used / meetingCount) * 1000) / 10 : 0;
  }
  const memory = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM meeting_memories WHERE is_mock = false`,
  );
  const actionsDone = await countEvents("action_item_completed", "all");
  const actionsTotal = await neonOne<{ count: string }>(
    `SELECT COALESCE(SUM(jsonb_array_length(action_items_json)), 0)::text AS count
       FROM meeting_memories`,
  );
  const totalActions = Number(actionsTotal?.count ?? 0);
  return {
    period,
    joinSuccessRate:
      joinAttempts > 0 ? Math.round((joins / joinAttempts) * 1000) / 10 : 0,
    joinAttempts,
    joins,
    timeToJoinP50: percentile(times, 50),
    timeToJoinP90: percentile(times, 90),
    rejoinSuccessRate:
      rejoinAttempts > 0
        ? Math.round((rejoinSuccess / rejoinAttempts) * 1000) / 10
        : 0,
    totalRejoins: rejoinSuccess,
    dropRate:
      Number(drops?.total ?? 0) > 0
        ? Math.round(
            (Number(drops?.dropped ?? 0) / Number(drops?.total ?? 0)) * 1000,
          ) / 10
        : 0,
    avgDuration: Math.round(Number(duration?.avg ?? 0)),
    medianDuration: Math.round(Number(duration?.median ?? 0)),
    maxConcurrent: Number(duration?.maxc ?? 0),
    adoption: {
      screenShare: await adoption("screen_share_toggled"),
      whiteboard: await adoption("whiteboard_interacted"),
      fullscreen: await adoption("fullscreen_toggled"),
      pip: await adoption("pip_docked"),
      memoryCard:
        meetingCount > 0
          ? Math.round((Number(memory?.count ?? 0) / meetingCount) * 1000) / 10
          : 0,
      actionItems:
        totalActions > 0
          ? Math.round((actionsDone / totalActions) * 1000) / 10
          : 0,
    },
  };
}

export async function getAdminEngagement(period: string) {
  await ensurePilotV2Schema();
  const messages7d = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM messages
      WHERE message_type = 'text' AND created_at >= now() - interval '7 days'`,
  );
  const messages30d = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM messages
      WHERE message_type = 'text' AND created_at >= now() - interval '30 days'`,
  );
  const activeUsers = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT sender_id)::text AS count FROM messages
      WHERE sender_id IS NOT NULL AND created_at >= now() - interval '7 days'`,
  );
  const channels = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM channels`,
  );
  const channelsWithMeet = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT linked_channel_id)::text AS count FROM meetings
      WHERE linked_channel_id IS NOT NULL
        AND created_at >= now() - interval '7 days'`,
  );
  const ended = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM meetings WHERE status = 'ended'`,
  );
  const continued = await neonOne<{ count: string }>(
    `SELECT COUNT(DISTINCT meeting_id)::text AS count FROM meeting_memories mem
      WHERE mem.channel_message_id IS NOT NULL
        AND (
          EXISTS (
            SELECT 1 FROM messages m
             WHERE m.channel_id = (
               SELECT linked_channel_id FROM meetings WHERE id = mem.meeting_id
             )
             AND m.created_at > mem.created_at
             AND m.message_type = 'text'
          )
          OR mem.action_items_json::text LIKE '%"done"%'
        )`,
  );
  const fa = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM users WHERE preferred_locale = 'fa'`,
  );
  const en = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM users WHERE preferred_locale = 'en'`,
  );
  const bilingual = await neonOne<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM analytics_events
      WHERE event_name = 'decisions_pushed_to_asatalk'
        AND (properties_json->>'bilingual_ready') = 'true'`,
  );
  const cohorts = await neonQuery<{
    week: string;
    size: string;
    w0: string;
    w1: string;
    w2: string;
    w4: string;
  }>(
    `WITH cohort AS (
       SELECT id, date_trunc('week', created_at) AS week, created_at
         FROM users
     )
     SELECT to_char(c.week, 'YYYY-MM-DD') AS week,
            COUNT(*)::text AS size,
            COUNT(*) FILTER (
              WHERE EXISTS (
                SELECT 1 FROM analytics_events e
                 WHERE e.user_id = c.id
                   AND e.created_at < c.week + interval '7 days'
              )
            )::text AS w0,
            COUNT(*) FILTER (
              WHERE EXISTS (
                SELECT 1 FROM analytics_events e
                 WHERE e.user_id = c.id
                   AND e.created_at >= c.week + interval '7 days'
                   AND e.created_at < c.week + interval '14 days'
              )
            )::text AS w1,
            COUNT(*) FILTER (
              WHERE EXISTS (
                SELECT 1 FROM analytics_events e
                 WHERE e.user_id = c.id
                   AND e.created_at >= c.week + interval '14 days'
                   AND e.created_at < c.week + interval '21 days'
              )
            )::text AS w2,
            COUNT(*) FILTER (
              WHERE EXISTS (
                SELECT 1 FROM analytics_events e
                 WHERE e.user_id = c.id
                   AND e.created_at >= c.week + interval '28 days'
                   AND e.created_at < c.week + interval '35 days'
              )
            )::text AS w4
       FROM cohort c
      GROUP BY c.week
      ORDER BY c.week`,
  );
  const msg7 = Number(messages7d?.count ?? 0);
  const active = Number(activeUsers?.count ?? 0);
  const channelCount = Number(channels?.count ?? 0);
  const endedCount = Number(ended?.count ?? 0);
  const localeTotal = Number(fa?.count ?? 0) + Number(en?.count ?? 0);
  return {
    period,
    messages7d: msg7,
    messages30d: Number(messages30d?.count ?? 0),
    messagesPerActiveUser:
      active > 0 ? Math.round((msg7 / active) * 10) / 10 : 0,
    channelToMeeting:
      channelCount > 0
        ? Math.round(
            (Number(channelsWithMeet?.count ?? 0) / channelCount) * 1000,
          ) / 10
        : 0,
    meetingContinuity:
      endedCount > 0
        ? Math.round((Number(continued?.count ?? 0) / endedCount) * 1000) / 10
        : 0,
    languageSplit: {
      fa:
        localeTotal > 0
          ? Math.round((Number(fa?.count ?? 0) / localeTotal) * 1000) / 10
          : 0,
      en:
        localeTotal > 0
          ? Math.round((Number(en?.count ?? 0) / localeTotal) * 1000) / 10
          : 0,
      bilingualToggles: Number(bilingual?.count ?? 0),
    },
    cohorts: cohorts.map((row) => {
      const size = Number(row.size);
      const pct = (value: string) =>
        size > 0 ? Math.round((Number(value) / size) * 1000) / 10 : 0;
      return {
        week: row.week,
        size,
        w0: pct(row.w0),
        w1: pct(row.w1),
        w2: pct(row.w2),
        w4: pct(row.w4),
      };
    }),
  };
}

export async function getAdminOps() {
  await ensurePilotV2Schema();
  const users = await neonQuery<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    utm_source: string | null;
    last_seen_at: string | null;
    created_at: string;
    suspended_at: string | null;
    messages: string;
    meetings: string;
  }>(
    `SELECT u.id, u.email, u.display_name, u.role, u.utm_source, u.last_seen_at,
            u.created_at, u.suspended_at,
            (SELECT COUNT(*) FROM messages m WHERE m.sender_id = u.id)::text AS messages,
            (SELECT COUNT(*) FROM meeting_participants p WHERE p.user_id = u.id)::text AS meetings
       FROM users u
      ORDER BY u.created_at DESC`,
  );
  const invites = await neonQuery<{
    id: string;
    email: string;
    role: string;
    status: string;
    created_at: string;
  }>(
    `SELECT id, email, role, status, created_at
       FROM pilot_invites
      ORDER BY created_at DESC`,
  );
  const rooms = await neonQuery<{
    id: string;
    title: string;
    host_name: string;
    started_at: string | null;
    participants: string;
  }>(
    `SELECT m.id, m.title, u.display_name AS host_name, m.started_at,
            COUNT(p.id) FILTER (WHERE p.left_at IS NULL)::text AS participants
       FROM meetings m
       JOIN users u ON u.id = m.host_user_id
       LEFT JOIN meeting_participants p ON p.meeting_id = m.id
      WHERE m.status = 'live'
      GROUP BY m.id, u.display_name
      ORDER BY m.started_at DESC`,
  );
  const errors = await neonQuery<{
    id: string;
    event_name: string;
    created_at: string;
    properties_json: Record<string, unknown> | string;
  }>(
    `SELECT id, event_name, created_at, properties_json
       FROM analytics_events
      WHERE event_name IN ('email_auth_failed', 'webrtc_connect_failed')
      ORDER BY created_at DESC
      LIMIT 50`,
  );
  const setting = await neonOne<{ value: { inviteOnly?: boolean } | string }>(
    `SELECT value FROM pilot_settings WHERE key = 'access'`,
  );
  const value =
    typeof setting?.value === "string"
      ? (JSON.parse(setting.value) as { inviteOnly?: boolean })
      : (setting?.value ?? { inviteOnly: true });
  return {
    users: users.map((row) => ({
      id: row.id,
      email: row.email,
      displayName: row.display_name,
      role: row.role,
      utmSource: row.utm_source,
      lastActive: row.last_seen_at,
      createdAt: row.created_at,
      messages: Number(row.messages),
      meetings: Number(row.meetings),
      status: row.suspended_at ? "suspended" : "active",
    })),
    invites,
    liveRooms: rooms.map((row) => ({
      id: row.id,
      title: row.title,
      hostName: row.host_name,
      startedAt: row.started_at,
      participants: Number(row.participants),
    })),
    errors: errors.map((row) => ({
      id: row.id,
      eventName: row.event_name,
      createdAt: row.created_at,
      properties:
        typeof row.properties_json === "string"
          ? JSON.parse(row.properties_json)
          : row.properties_json,
    })),
    inviteOnly: value.inviteOnly !== false,
  };
}

export async function createPilotInvite(admin: PilotUserRow, rawBody: unknown) {
  const body = (rawBody ?? {}) as Record<string, unknown>;
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email.includes("@")) throw new ApiError("bad_request", 400);
  const role = body.role === "owner" ? "owner" : "member";
  const { hmacHex } = await import("@/lib/server/crypto-auth");
  const inserted = await neonOne<{ id: string }>(
    `INSERT INTO pilot_invites (email, email_hash, display_name, role, status, invited_by_email)
     VALUES ($1, $2, $3, $4, 'active', $5)
     ON CONFLICT (email) DO UPDATE
       SET status = 'active', revoked_at = NULL, updated_at = now()
     RETURNING id`,
    [
      email,
      hmacHex(`email:${email}`),
      typeof body.displayName === "string"
        ? body.displayName
        : email.split("@")[0],
      role,
      admin.email,
    ],
  );
  const { logAnalyticsEvent } = await import("@/lib/server/pilot-analytics");
  await logAnalyticsEvent({
    eventName: "pilot_invite_created",
    userId: admin.id,
    properties: { inviteId: inserted?.id, role, source: "admin" },
  });
  return { ok: true, id: inserted?.id };
}

export async function revokePilotInvite(inviteId: string) {
  await neonQuery(
    `UPDATE pilot_invites
        SET status = 'revoked', revoked_at = now(), updated_at = now()
      WHERE id = $1`,
    [inviteId],
  );
  return { ok: true };
}

export async function setInviteOnly(inviteOnly: boolean) {
  await neonQuery(
    `INSERT INTO pilot_settings (key, value, updated_at)
     VALUES ('access', $1::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [JSON.stringify({ inviteOnly })],
  );
  return { inviteOnly };
}

export async function forceEndMeeting(admin: PilotUserRow, meetingId: string) {
  return endPilotMeeting(meetingId, admin);
}

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => {
    const text = value == null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((key) => escape(row[key])).join(",")),
  ].join("\n");
}
