/**
 * External service adapter stubs (defaulting to mock per asa-v3-infrastructure.md).
 * Real Google OAuth, Google Calendar, and LLM/STT providers plug in here without changing UI code.
 */

export interface GoogleAuthStubResult {
  mode: "mock";
  messageFa: string;
  messageEn: string;
  suggestedDemoEmail: string;
}

export const googleAuthAdapter = {
  isLive: false,
  async startSignIn(): Promise<GoogleAuthStubResult> {
    await new Promise((r) => setTimeout(r, 320));
    return {
      mode: "mock",
      messageFa:
        "ورود با گوگل در نسخهٔ پیش‌نمایش به‌صورت نمایشی فعال است. برای ورود واقعی از ایمیل دعوت‌شده و کد یک‌بارمصرف استفاده کنید.",
      messageEn:
        "Google Sign-In is in preview demo mode. Use your invited email and one-time code to sign in.",
      suggestedDemoEmail: "sinaaghaahmadi@gmail.com",
    };
  },
};

export interface CalendarAdapterEvent {
  id: string;
  title: string;
  titleEn?: string | null;
  startsAt: string;
  durationMinutes: number;
  source: "asa" | "google_mock";
  meetingCode?: string | null;
  channelId?: string | null;
  notes?: string | null;
}

export const googleCalendarAdapter = {
  isLive: false,
  getMockEvents(): CalendarAdapterEvent[] {
    const now = new Date();
    const d1 = new Date(now);
    d1.setHours(13, 0, 0, 0);
    const d2 = new Date(now);
    d2.setDate(now.getDate() + 1);
    d2.setHours(11, 0, 0, 0);
    return [
      {
        id: "gcal-mock-1",
        title: "Google Calendar · Client Sync (Demo)",
        startsAt: d1.toISOString(),
        durationMinutes: 30,
        source: "google_mock",
      },
      {
        id: "gcal-mock-2",
        title: "Google Calendar · Sprint Review (Demo)",
        startsAt: d2.toISOString(),
        durationMinutes: 45,
        source: "google_mock",
      },
    ];
  },
};
