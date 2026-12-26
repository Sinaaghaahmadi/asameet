import type { NextRequest } from "next/server";
import type { PoolClient } from "@neondatabase/serverless";
import { ApiError, userAgentOf } from "@/lib/server/api";
import {
  generateMagicToken,
  generateOtpCode,
  generateSessionToken,
  hashMagicToken,
  hashOtp,
  hashSessionToken,
  hashesEqual,
  isEmail,
  normalizeEmail,
  normalizeOtpCode,
} from "@/lib/server/crypto-auth";
import {
  appOrigin,
  isPreviewEmailMode,
  magicLinkUrl,
  sendPilotAuthEmail,
} from "@/lib/server/email";
import {
  neonConfigured,
  neonOne,
  neonQuery,
  withNeonTransaction,
} from "@/lib/server/neon";
import type { User } from "@/lib/types";

export const INVITE_REQUIRED_MESSAGE =
  "این ایمیل در فهرست دعوت‌شدگان پایلوت ثبت نشده است. برای دریافت دسترسی با برگزارکننده جلسه هماهنگ کنید.";
export const TOKEN_EXPIRED_MESSAGE =
  "کد یا لینک ورود منقضی شده است. لطفاً دوباره درخواست دهید.";
export const TOO_MANY_ATTEMPTS_MESSAGE =
  "تعداد تلاش‌ها بیش از حد مجاز است. لطفاً کد جدید درخواست کنید.";
export const RESEND_COOLDOWN_MESSAGE =
  "برای ارسال دوباره کد باید ۶۰ ثانیه صبر کنید.";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const OTP_TTL_SQL = "now() + interval '10 minutes'";
const DEVICE_TYPES = new Set(["desktop", "mobile", "tablet", "unknown"]);

export interface PilotInviteRow {
  id: string;
  email: string;
  display_name: string | null;
  role: "owner" | "member";
  status: string;
}

export interface PilotUserRow {
  id: string;
  invite_id: string;
  email: string;
  display_name: string;
  role: "owner" | "member";
  preferred_locale: string;
  last_seen_at: string | null;
}

interface TokenRow {
  id: string;
  invite_id: string;
  email: string;
  otp_code_hash: string;
  magic_token_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  consumed_at: string | null;
}

export interface AuthSuccess {
  user: User;
  token: string;
  isNew: boolean;
}

export function clientIp(req: NextRequest): string | null {
  const raw =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "";
  if (!raw) return null;
  if (/^[0-9.]+$/.test(raw) || raw.includes(":")) return raw;
  return null;
}

export function requestOrigin(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  if (host) return `${proto}://${host}`;
  return appOrigin();
}

export function parseDeviceType(
  value: unknown,
  userAgent: string,
): "desktop" | "mobile" | "tablet" | "unknown" {
  if (typeof value === "string" && DEVICE_TYPES.has(value)) {
    return value as "desktop" | "mobile" | "tablet" | "unknown";
  }
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablet";
  if (/mobi|android|iphone/.test(ua)) return "mobile";
  if (ua) return "desktop";
  return "unknown";
}

export function toAppUser(row: PilotUserRow): User {
  const local = row.email.split("@")[0] || "pilot";
  return {
    id: row.id,
    username: local.replace(/[^a-z0-9._-]/gi, "").slice(0, 32) || "pilot",
    displayName: row.display_name,
    avatar: null,
    email: row.email,
    role: row.role === "owner" ? "admin" : "user",
    status: "online",
    isOnline: true,
    isSuspended: false,
    lastSeen: row.last_seen_at ?? new Date().toISOString(),
    hasPassword: false,
  };
}

export async function findActiveInvite(
  email: string,
): Promise<PilotInviteRow | null> {
  return neonOne<PilotInviteRow>(
    `SELECT id, email, display_name, role, status
       FROM pilot_invites
      WHERE email = $1
        AND status IN ('active', 'accepted')
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())`,
    [email],
  );
}

export async function logKpiEvent(input: {
  eventName: string;
  userId?: string | null;
  meetingId?: string | null;
  inviteId?: string | null;
  latencyMs?: number | null;
  payload?: Record<string, unknown>;
}): Promise<void> {
  await neonQuery(
    `INSERT INTO pilot_kpi_events (event_name, user_id, meeting_id, invite_id, latency_ms, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      input.eventName,
      input.userId ?? null,
      input.meetingId ?? null,
      input.inviteId ?? null,
      input.latencyMs ?? null,
      JSON.stringify(input.payload ?? {}),
    ],
  );
}

export async function requestEmailAuth(
  req: NextRequest,
  rawEmail: string,
): Promise<{
  email: string;
  ttl: number;
  previewOtp?: string;
  previewMagicLink?: string;
}> {
  const email = normalizeEmail(rawEmail);
  if (!isEmail(email)) throw new ApiError("bad_request", 400);

  if (process.env.PILOT_EMAIL_SEND_ENABLED !== "1" || isPreviewEmailMode()) {
    throw new ApiError("delivery_paused", 503, "ارسال کد ورود پایلوت هنوز فعال نشده است.");
  }
  const invite = await findActiveInvite(email);
  if (!invite) {
    throw new ApiError("invite_required", 403, INVITE_REQUIRED_MESSAGE);
  }

  const recent = await neonOne<{ created_at: string }>(
    `SELECT created_at
       FROM email_auth_tokens
      WHERE email = $1
      ORDER BY created_at DESC
      LIMIT 1`,
    [email],
  );
  if (recent && Date.now() - new Date(recent.created_at).getTime() < 60_000) {
    throw new ApiError("resend_cooldown", 429, RESEND_COOLDOWN_MESSAGE);
  }

  const code = generateOtpCode();
  const magicToken = generateMagicToken();
  const origin = appOrigin(requestOrigin(req));
  const magicLink = magicLinkUrl(magicToken, origin);
  const ip = clientIp(req);
  const userAgent = userAgentOf(req);

  const inserted = await withNeonTransaction(async (client) => {
    await client.query(
      `UPDATE email_auth_tokens
          SET consumed_at = now()
        WHERE email = $1
          AND consumed_at IS NULL`,
      [email],
    );
    const result = await client.query<{ id: string }>(
      `INSERT INTO email_auth_tokens (
          invite_id, email, otp_code_hash, magic_token_hash,
          delivery_status, attempts, max_attempts, expires_at,
          requested_ip, user_agent
        ) VALUES (
          $1, $2, $3, $4, 'queued', 0, 5, ${OTP_TTL_SQL}, $5::inet, $6
        )
        RETURNING id`,
      [
        invite.id,
        email,
        hashOtp(email, code),
        hashMagicToken(magicToken),
        ip,
        userAgent,
      ],
    );
    await client.query(
      `INSERT INTO pilot_kpi_events (event_name, invite_id, payload)
       VALUES ('email_auth_requested', $1, $2::jsonb)`,
      [invite.id, JSON.stringify({ email })],
    );
    return result.rows[0];
  });

  try {
    const delivered = await sendPilotAuthEmail({ to: email, code, magicLink });
    await neonQuery(
      `UPDATE email_auth_tokens
          SET delivery_status = 'delivered',
              delivery_latency_ms = $2
        WHERE id = $1`,
      [inserted.id, delivered.latencyMs],
    );
    await logKpiEvent({
      eventName: "email_auth_delivered",
      inviteId: invite.id,
      latencyMs: delivered.latencyMs,
      payload: { email, mode: delivered.mode },
    });
    const { logAnalyticsEvent } = await import("@/lib/server/pilot-analytics");
    await logAnalyticsEvent({
      eventName: "email_auth_requested",
      inviteId: invite.id,
      properties: { method: "email_otp", invite_matched: true },
    });
    return {
      email,
      ttl: 600,
      ...(isPreviewEmailMode()
        ? {
            previewOtp: delivered.previewOtp,
            previewMagicLink: delivered.previewMagicLink,
          }
        : {}),
    };
  } catch (error) {
    await neonQuery(
      `UPDATE email_auth_tokens SET delivery_status = 'failed' WHERE id = $1`,
      [inserted.id],
    ).catch(() => undefined);
    const { logAnalyticsEvent } = await import("@/lib/server/pilot-analytics");
    await logAnalyticsEvent({
      eventName: "email_auth_failed",
      properties: {
        reason: error instanceof Error ? error.message : "delivery_failed",
        retry_count: 0,
      },
    });
    throw error;
  }
}

async function consumeTokenAndCreateSession(
  client: PoolClient,
  token: TokenRow,
  method: "email_otp" | "magic_link",
  req: NextRequest,
  deviceType?: unknown,
): Promise<AuthSuccess> {
  const consumed = await client.query<TokenRow>(
    `UPDATE email_auth_tokens
        SET consumed_at = now(),
            verified_method = $2
      WHERE id = $1
        AND consumed_at IS NULL
        AND expires_at > now()
        AND delivery_status = 'delivered'
        AND attempts < max_attempts
      RETURNING id, invite_id, email, otp_code_hash, magic_token_hash,
                attempts, max_attempts, expires_at, consumed_at`,
    [token.id, method],
  );
  const row = consumed.rows[0];
  if (!row) {
    throw new ApiError("token_expired", 410, TOKEN_EXPIRED_MESSAGE);
  }

  const inviteResult = await client.query<PilotInviteRow>(
    `SELECT id, email, display_name, role, status
       FROM pilot_invites
      WHERE id = $1
        AND status IN ('active', 'accepted')
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())`,
    [row.invite_id],
  );
  const invite = inviteResult.rows[0];
  if (!invite) {
    throw new ApiError("invite_required", 403, INVITE_REQUIRED_MESSAGE);
  }

  const existing = await client.query<PilotUserRow>(
    `SELECT id, invite_id, email, display_name, role, preferred_locale, last_seen_at
       FROM users WHERE email = $1`,
    [row.email],
  );
  let user = existing.rows[0] ?? null;
  const isNew = !user;
  if (!user) {
    const displayName =
      invite.display_name?.trim() || row.email.split("@")[0] || "کاربر پایلوت";
    const inserted = await client.query<PilotUserRow>(
      `INSERT INTO users (invite_id, email, display_name, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE
         SET last_seen_at = now(), updated_at = now()
       RETURNING id, invite_id, email, display_name, role, preferred_locale, last_seen_at`,
      [invite.id, row.email, displayName, invite.role],
    );
    user = inserted.rows[0];
  } else {
    await client.query(
      `UPDATE users SET last_seen_at = now(), updated_at = now() WHERE id = $1`,
      [user.id],
    );
  }

  await client.query(
    `UPDATE pilot_invites
        SET status = 'accepted',
            accepted_at = COALESCE(accepted_at, now()),
            updated_at = now()
      WHERE id = $1`,
    [invite.id],
  );

  const sessionToken = generateSessionToken();
  const userAgent = userAgentOf(req);
  const device = parseDeviceType(deviceType, userAgent);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await client.query(
    `INSERT INTO user_sessions (
        user_id, session_token_hash, device_type, device_label,
        user_agent, ip_address, auth_method, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6::inet, $7, $8::timestamptz)`,
    [
      user.id,
      hashSessionToken(sessionToken),
      device,
      device,
      userAgent,
      clientIp(req),
      method,
      expiresAt,
    ],
  );

  await client.query(
    `INSERT INTO pilot_kpi_events (event_name, user_id, invite_id, payload)
     VALUES ('email_auth_verified', $1, $2, $3::jsonb)`,
    [user.id, invite.id, JSON.stringify({ method, email: row.email })],
  );
  const { logAnalyticsEvent } = await import("@/lib/server/pilot-analytics");
  await logAnalyticsEvent({
    eventName: "email_auth_verified",
    userId: user.id,
    properties: { is_new_user: isNew, method },
  });
  await client.query(
    `INSERT INTO pilot_kpi_events (event_name, user_id, invite_id, payload)
     VALUES ('device_linked', $1, $2, $3::jsonb)`,
    [user.id, invite.id, JSON.stringify({ deviceType: device, method })],
  );

  return { user: toAppUser(user), token: sessionToken, isNew };
}

export async function verifyEmailOtp(
  req: NextRequest,
  rawEmail: string,
  rawCode: string,
  deviceType?: unknown,
): Promise<AuthSuccess> {
  const email = normalizeEmail(rawEmail);
  const code = normalizeOtpCode(rawCode);
  if (!isEmail(email) || !/^\d{6}$/.test(code)) {
    throw new ApiError("bad_request", 400);
  }

  const result = await withNeonTransaction(async (client) => {
    const found = await client.query<TokenRow>(
      `SELECT id, invite_id, email, otp_code_hash, magic_token_hash,
              attempts, max_attempts, expires_at, consumed_at
         FROM email_auth_tokens
        WHERE email = $1
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE`,
      [email],
    );
    const token = found.rows[0];
    if (!token || token.consumed_at) {
      throw new ApiError("token_expired", 410, TOKEN_EXPIRED_MESSAGE);
    }
    if (new Date(token.expires_at).getTime() <= Date.now()) {
      throw new ApiError("token_expired", 410, TOKEN_EXPIRED_MESSAGE);
    }
    if (token.attempts >= token.max_attempts) {
      throw new ApiError("too_many_attempts", 429, TOO_MANY_ATTEMPTS_MESSAGE);
    }
    if (!hashesEqual(token.otp_code_hash, hashOtp(email, code))) {
      const bumped = await client.query<{
        attempts: number;
        max_attempts: number;
      }>(
        `UPDATE email_auth_tokens
            SET attempts = attempts + 1
          WHERE id = $1
          RETURNING attempts, max_attempts`,
        [token.id],
      );
      const next = bumped.rows[0];
      if (next && next.attempts >= next.max_attempts) {
        return new ApiError("too_many_attempts", 429, TOO_MANY_ATTEMPTS_MESSAGE);
      }
      return new ApiError("invalid_code", 401, "کد واردشده نادرست است.");
    }
    return consumeTokenAndCreateSession(
      client,
      token,
      "email_otp",
      req,
      deviceType,
    );
  });
  if (result instanceof ApiError) throw result;
  return result;
}

export async function verifyMagicLink(
  req: NextRequest,
  rawToken: string,
): Promise<AuthSuccess> {
  const tokenValue = rawToken.trim();
  if (!tokenValue) {
    throw new ApiError("token_expired", 410, TOKEN_EXPIRED_MESSAGE);
  }
  const tokenHash = hashMagicToken(tokenValue);
  return withNeonTransaction(async (client) => {
    const found = await client.query<TokenRow>(
      `SELECT id, invite_id, email, otp_code_hash, magic_token_hash,
              attempts, max_attempts, expires_at, consumed_at
         FROM email_auth_tokens
        WHERE magic_token_hash = $1
        FOR UPDATE`,
      [tokenHash],
    );
    const token = found.rows[0];
    if (!token || token.consumed_at) {
      throw new ApiError("token_expired", 410, TOKEN_EXPIRED_MESSAGE);
    }
    if (new Date(token.expires_at).getTime() <= Date.now()) {
      throw new ApiError("token_expired", 410, TOKEN_EXPIRED_MESSAGE);
    }
    return consumeTokenAndCreateSession(
      client,
      token,
      "magic_link",
      req,
      undefined,
    );
  });
}

export async function lookupNeonSession(
  sessionToken: string,
): Promise<User | null> {
  if (!neonConfigured()) return null;
  const row = await neonOne<PilotUserRow>(
    `SELECT u.id, u.invite_id, u.email, u.display_name, u.role,
            u.preferred_locale, u.last_seen_at
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       JOIN pilot_invites i ON i.id = u.invite_id AND i.email = u.email
      WHERE s.session_token_hash = $1
        AND i.status IN ('active', 'accepted')
        AND i.revoked_at IS NULL
        AND (i.expires_at IS NULL OR i.expires_at > now())
        AND s.revoked_at IS NULL
        AND s.expires_at > now()`,
    [hashSessionToken(sessionToken)],
  );
  if (!row) return null;
  await neonQuery(
    `UPDATE user_sessions SET last_active_at = now() WHERE session_token_hash = $1`,
    [hashSessionToken(sessionToken)],
  ).catch(() => undefined);
  await neonQuery(
    `UPDATE users SET last_seen_at = now(), updated_at = now() WHERE id = $1`,
    [row.id],
  ).catch(() => undefined);
  return toAppUser(row);
}

export async function requireNeonUser(
  sessionToken: string,
): Promise<PilotUserRow> {
  const row = await neonOne<PilotUserRow>(
    `SELECT u.id, u.invite_id, u.email, u.display_name, u.role,
            u.preferred_locale, u.last_seen_at
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       JOIN pilot_invites i ON i.id = u.invite_id AND i.email = u.email
      WHERE s.session_token_hash = $1
        AND i.status IN ('active', 'accepted')
        AND i.revoked_at IS NULL
        AND (i.expires_at IS NULL OR i.expires_at > now())
        AND s.revoked_at IS NULL
        AND s.expires_at > now()`,
    [hashSessionToken(sessionToken)],
  );
  if (!row) throw new ApiError("unauthorized", 401);
  return row;
}

export async function revokeNeonSession(sessionToken: string): Promise<void> {
  if (!neonConfigured()) return;
  await neonQuery(
    `UPDATE user_sessions
        SET revoked_at = now()
      WHERE session_token_hash = $1
        AND revoked_at IS NULL`,
    [hashSessionToken(sessionToken)],
  );
}
