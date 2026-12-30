/**
 * Asa v4 AI Meeting Assistant State Machine (per asa-v3-infrastructure.md).
 * off -> invited -> awaiting_consent -> listening <-> paused -> writing -> draft_ready -> approved -> published
 */

export type AssistantState =
  | "off"
  | "invited"
  | "awaiting_consent"
  | "listening"
  | "paused"
  | "writing"
  | "draft_ready"
  | "approved"
  | "published";

export type AssistantAction =
  | "INVITE"
  | "REQUEST_CONSENT"
  | "GRANT_CONSENT"
  | "PAUSE"
  | "RESUME"
  | "FINISH_MEETING"
  | "DRAFT_READY"
  | "HOST_APPROVE"
  | "PUBLISH"
  | "RESET";

const TRANSITIONS: Record<AssistantState, Partial<Record<AssistantAction, AssistantState>>> = {
  off: { INVITE: "invited", GRANT_CONSENT: "listening" },
  invited: { REQUEST_CONSENT: "awaiting_consent", GRANT_CONSENT: "listening", RESET: "off" },
  awaiting_consent: { GRANT_CONSENT: "listening", RESET: "off" },
  listening: { PAUSE: "paused", FINISH_MEETING: "writing", RESET: "off" },
  paused: { RESUME: "listening", FINISH_MEETING: "writing", RESET: "off" },
  writing: { DRAFT_READY: "draft_ready", RESET: "off" },
  draft_ready: { HOST_APPROVE: "approved", PUBLISH: "published", RESET: "off" },
  approved: { PUBLISH: "published", RESET: "off" },
  published: { RESET: "off" },
};

export function transitionAssistant(
  current: AssistantState,
  action: AssistantAction,
): AssistantState {
  return TRANSITIONS[current]?.[action] ?? current;
}

export interface LiveAssistantNote {
  id: string;
  kind: "decision" | "task" | "question";
  textFa: string;
  textEn: string;
  metaFa: string;
  metaEn: string;
}

export const MOCK_LIVE_NOTES: LiveAssistantNote[] = [
  {
    id: "n-1",
    kind: "decision",
    textFa: "صفحهٔ اصلی با دو ورودی آساتاک و آسامیت یکپارچه می‌شود.",
    textEn: "Unify the home experience with AsaTalk and AsaMeet entry points.",
    metaFa: "میزبان · ۰۱:۱۰",
    metaEn: "Host · 01:10",
  },
  {
    id: "n-2",
    kind: "task",
    textFa: "بررسی نهایی نسخهٔ موبایل و حالت کاهش حرکت قبل از انتشار",
    textEn: "Verify mobile layout and reduced-motion mode before release",
    metaFa: "مسئول: تیم محصول",
    metaEn: "Owner: Product team",
  },
  {
    id: "n-3",
    kind: "question",
    textFa: "آیا اتصال مستقیم Google Calendar در فاز بعدی فعال شود؟",
    textEn: "Should live Google Calendar sync be enabled in the next phase?",
    metaFa: "باز · ۰۳:۴۰",
    metaEn: "Open · 03:40",
  },
];

export function mockAnswerAssistantQuestion(question: string, lang: "fa" | "en"): string {
  const q = question.trim();
  if (!q) {
    return lang === "fa"
      ? "تا الان یک تصمیم اصلی، یک کار پیگیری و یک سؤال باز ثبت شده است."
      : "So far 1 decision, 1 action item, and 1 open question have been logged.";
  }
  return lang === "fa"
    ? `بر اساس یادداشت‌های زندهٔ جلسه (حالت نمونه): دربارهٔ «${q}» تصمیم گرفتیم نسخهٔ پیش‌نمایش را دوطرفه تست کنیم و نتیجه را در گفتگوی آساتاک ثبت کنیم.`
    : `Based on live meeting notes (mock adapter): regarding "${q}", the team agreed to validate the preview two-way and publish the summary back to AsaTalk.`;
}
