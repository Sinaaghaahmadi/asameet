import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, errorResponse, requireToken } from "@/lib/server/api";
import { neonQuery } from "@/lib/server/neon";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import { ensurePilotV2Schema } from "@/lib/server/pilot-schema";
import {
  ensureTestFlagsBackfilled,
  isQaRequest,
  isQaTitle,
} from "@/lib/server/pilot-test-flag";

export const runtime = "nodejs";

interface CalendarRow {
  id: string;
  title: string;
  title_en: string | null;
  starts_at: string;
  duration_minutes: number;
  channel_id: string | null;
  meeting_code: string | null;
  notes: string | null;
  created_at: string;
}

export async function GET(req: NextRequest) {
  try {
    const token = await requireToken();
    await requireNeonUser(token);
    await ensureTestFlagsBackfilled();
    const rows = await neonQuery<CalendarRow>(
      `SELECT id, title, title_en, starts_at, duration_minutes, channel_id, meeting_code, notes, created_at
       FROM calendar_events
       WHERE ($1::boolean OR is_test = false)
       ORDER BY starts_at ASC
       LIMIT 100`,
      [isQaRequest(req)],
    );
    return NextResponse.json({
      events: rows.map((r) => ({
        id: r.id,
        title: r.title,
        titleEn: r.title_en,
        startsAt: r.starts_at,
        durationMinutes: r.duration_minutes,
        source: "asa" as const,
        channelId: r.channel_id,
        meetingCode: r.meeting_code,
        notes: r.notes,
      })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const token = await requireToken();
    const user = await requireNeonUser(token);
    await ensurePilotV2Schema();
    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      startsAt?: string;
      durationMinutes?: number;
      channelId?: string | null;
      notes?: string | null;
    };
    const title = (body.title || "").trim() || "جلسهٔ زمان‌بندی‌شده";
    const startsAt = body.startsAt ? new Date(body.startsAt) : new Date(Date.now() + 3600_000);
    const duration = Math.min(240, Math.max(15, Number(body.durationMinutes) || 30));
    let channelIsTest = false;
    if (body.channelId) {
      const ch = await neonQuery<{ is_test: boolean }>(
        `SELECT is_test FROM channels WHERE id = $1`,
        [body.channelId],
      ).catch(() => [] as { is_test: boolean }[]);
      channelIsTest = Boolean(ch[0]?.is_test);
    }
    const isTest = isQaRequest(req) || isQaTitle(title) || channelIsTest;
    const rows = await neonQuery<CalendarRow>(
      `INSERT INTO calendar_events (title, starts_at, duration_minutes, created_by, channel_id, notes, is_test)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, title, title_en, starts_at, duration_minutes, channel_id, meeting_code, notes, created_at`,
      [title, startsAt.toISOString(), duration, user.id, body.channelId || null, body.notes || null, isTest],
    );
    const r = rows[0];
    return NextResponse.json(
      {
        event: {
          id: r.id,
          title: r.title,
          startsAt: r.starts_at,
          durationMinutes: r.duration_minutes,
          source: "asa" as const,
          channelId: r.channel_id,
          meetingCode: r.meeting_code,
          notes: r.notes,
        },
      },
      { status: 201 },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
