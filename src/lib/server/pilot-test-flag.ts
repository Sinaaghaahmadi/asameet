import { neonQuery } from "@/lib/server/neon";
import { ensurePilotV2Schema } from "@/lib/server/pilot-schema";

/**
 * QA / test data tagging (v4.0.1).
 * Rows created by automated QA are flagged `is_test = true` and hidden from the
 * normal UI. A QA run opts in to seeing its own data with the `x-asa-qa: 1`
 * request header (or `?qa=1`). Titles that carry a known QA marker are tagged
 * as a safety net even when the header is missing.
 */
export const QA_HEADER = "x-asa-qa";

export const QA_TITLE_PATTERNS: RegExp[] = [
  /تیم آسا\s*(v?\d+\s*)?\d{3,}/i,
  /\[qa\]/i,
  /\bqa\b/i,
  /تست/,
  /پایلوت/,
  /بررسی v\d+\s*[—-]\s*\d+/i,
  /\be2e\b/i,
  /smoke/i,
  /playwright/i,
];

export function isQaTitle(title: string | null | undefined): boolean {
  if (!title) return false;
  return QA_TITLE_PATTERNS.some((re) => re.test(title));
}

export function isQaRequest(req: Request): boolean {
  if (req.headers.get(QA_HEADER) === "1") return true;
  try {
    return new URL(req.url).searchParams.get("qa") === "1";
  } catch {
    return false;
  }
}

let flagged = false;

/**
 * One-time (per server instance) backfill: tag legacy QA rows and make sure
 * QA meetings are ended. Non-destructive: only UPDATE, never DELETE.
 */
export async function ensureTestFlagsBackfilled(): Promise<void> {
  await ensurePilotV2Schema();
  if (flagged) return;
  flagged = true;
  try {
    await neonQuery(
      `UPDATE channels SET is_test = true
        WHERE is_test = false
          AND slug IS DISTINCT FROM 'demo-asa-product'
          AND slug IS DISTINCT FROM 'demo-asa-design'
          AND (title ~ 'تیم آسا\\s*(v?[0-9]+\\s*)?[0-9]{3,}'
            OR title ~* '\\[qa\\]|\\yqa\\y|\\ye2e\\y|smoke|playwright'
            OR title ~ 'تست|پایلوت|بررسی UI')`,
    );
    await neonQuery(
      `UPDATE meetings SET is_test = true
        WHERE is_test = false
          AND room_code <> 'DEMO401P'
          AND (title ~ 'تیم آسا\\s*(v?[0-9]+\\s*)?[0-9]{3,}'
            OR title ~* '\\[qa\\]|\\yqa\\y|\\ye2e\\y|smoke|playwright'
            OR title ~ 'تست|پایلوت'
            OR linked_channel_id IN (SELECT id FROM channels WHERE is_test = true))`,
    );
    await neonQuery(
      `UPDATE channels SET is_test = true
        WHERE is_test = false
          AND id IN (SELECT linked_channel_id FROM meetings WHERE is_test = true AND linked_channel_id IS NOT NULL)`,
    );
    await neonQuery(
      `UPDATE calendar_events SET is_test = true
        WHERE is_test = false
          AND (title ~ 'بررسی v[0-9]+\\s*[—-]\\s*[0-9]+'
            OR title ~* '\\[qa\\]|\\yqa\\y|\\ye2e\\y|smoke|playwright'
            OR title ~ 'تست|پایلوت'
            OR channel_id IN (SELECT id FROM channels WHERE is_test = true))`,
    );
    await neonQuery(
      `UPDATE meetings
          SET status = 'ended',
              ended_at = COALESCE(ended_at, now())
        WHERE is_test = true AND status IN ('live', 'scheduled')`,
    );
  } catch (error) {
    flagged = false;
    throw error;
  }
}
