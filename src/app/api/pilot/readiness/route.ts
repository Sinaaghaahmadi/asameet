import { neon } from "@neondatabase/serverless";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Public probe only reports aggregate prerequisites. Never return invite or DB details.
async function inspectData() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return "unavailable";
  try {
    const sql = neon(url, { fetchOptions: { signal: AbortSignal.timeout(5000), cache: "no-store" } });
    const [schema] = await sql`
      SELECT bool_and(to_regclass('public.' || t) IS NOT NULL) AS ready
      FROM unnest(ARRAY['pilot_invites','users','email_auth_tokens','user_sessions',
        'channels','channel_members','meetings','meeting_participants','meeting_summaries',
        'meeting_summary_items','messages','pilot_kpi_events','meeting_signals']) AS names(t)`;
    if (schema?.ready !== true) return "schema_pending";
    const [row] = await sql`
      SELECT EXISTS(SELECT 1 FROM public.pilot_invites
        WHERE status IN ('active','accepted') AND revoked_at IS NULL
          AND (expires_at IS NULL OR expires_at > now())) AS invited`;
    return row?.invited === true ? "ready" : "invites_pending";
  } catch {
    return "unavailable";
  }
}

let cached: { until: number; result: ReturnType<typeof inspectData> } | undefined;

export async function GET() {
  if (!cached || cached.until <= Date.now()) {
    cached = { until: Date.now() + 60000, result: inspectData() };
  }
  const data = await cached.result;
  return Response.json({ data }, {
    status: data === "ready" ? 200 : 503,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
