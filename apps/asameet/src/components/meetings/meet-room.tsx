"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AsaAuthCard } from "@asa/ui";
import { apiFetch } from "@/lib/client-api";
import type { Meeting, User } from "@/lib/types";

const AUTH_COPY = {
  title: "ورود به اتاق جلسه",
  subtitle: "ورود مهمان مجاز نیست. با نام کاربری یا ایمیل و رمز عبور وارد شوید.",
  identifier: "نام کاربری یا ایمیل",
  password: "رمز عبور",
  submit: "ورود و پیوستن",
  signup: "ساخت حساب و پیوستن",
  displayName: "نام نمایشی",
  email: "ایمیل",
  username: "نام کاربری",
  needAccount: "حساب ندارید؟ بسازید",
  haveAccount: "حساب دارید؟ وارد شوید",
};

export function MeetRoom({
  link,
  initiallySignedIn,
}: {
  link: string;
  initiallySignedIn: boolean;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(initiallySignedIn);
  const videoRef = useRef<HTMLVideoElement>(null);

  const loadMeeting = useCallback(async () => {
    const me = await apiFetch("/api/auth");
    if (!me.ok) {
      setUser(null);
      setReady(false);
      return;
    }
    const meData = (await me.json()) as { user: User };
    setUser(meData.user);
    const join = await apiFetch(`/api/meetings/${encodeURIComponent(link)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "join" }),
    });
    if (!join.ok) {
      const body = (await join.json().catch(() => ({}))) as { error?: string };
      setError(body.error === "not_found" ? "این جلسه پیدا نشد." : "ورود به جلسه ممکن نشد.");
      return;
    }
    const data = (await join.json()) as { meeting: Meeting };
    setMeeting(data.meeting);
    setReady(true);
  }, [link]);

  useEffect(() => {
    if (!initiallySignedIn) return;
    void loadMeeting();
  }, [initiallySignedIn, loadMeeting]);

  useEffect(() => {
    if (!meeting) return;
    let stream: MediaStream | null = null;
    void navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: true })
      .then((media) => {
        stream = media;
        if (videoRef.current) videoRef.current.srcObject = media;
      })
      .catch(() => undefined);
    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [meeting]);

  async function login(identifier: string, password: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: identifier, password }),
      });
      if (!res.ok) {
        setError("نام کاربری، ایمیل یا رمز عبور نادرست است.");
        return;
      }
      await loadMeeting();
    } finally {
      setBusy(false);
    }
  }

  async function signup(input: {
    username: string;
    email: string;
    password: string;
    displayName: string;
  }) {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "signup", ...input }),
      });
      if (!res.ok) {
        setError("ساخت حساب انجام نشد. نام کاربری، ایمیل و رمز را بررسی کنید.");
        return;
      }
      await loadMeeting();
    } finally {
      setBusy(false);
    }
  }

  if (!user || !meeting) {
    return (
      <div>
        <AsaAuthCard copy={AUTH_COPY} busy={busy} error={error} onLogin={login} onSignup={signup} />
        {!ready && initiallySignedIn ? (
          <p className="p-4 text-center text-sm">در حال بررسی نشست...</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="asa-app flex min-h-dvh flex-col" dir="rtl" lang="fa">
      <header className="flex items-center gap-3 border-b border-[var(--asa-line)] bg-[var(--asa-surface)] px-4 py-3">
        <div>
          <h1 className="text-base font-black">{meeting.title}</h1>
          <p className="text-xs text-[var(--asa-muted)]">
            {user.displayName} · ورود مهمان غیرفعال است
          </p>
        </div>
        <span className="ms-auto rounded-full bg-[var(--asa-accent-soft)] px-3 py-1 text-xs font-bold text-[var(--asa-accent)]">
          {meeting.participantIds.length} شرکت‌کننده
        </span>
      </header>
      <main className="grid flex-1 gap-4 p-4 md:grid-cols-[2fr_1fr]">
        <section className="overflow-hidden rounded-2xl bg-black">
          <video ref={videoRef} autoPlay muted playsInline className="h-full min-h-64 w-full object-cover" />
        </section>
        <aside className="rounded-2xl bg-[var(--asa-surface)] p-4">
          <h2 className="font-bold">اتاق {meeting.link}</h2>
          <p className="mt-2 text-sm text-[var(--asa-muted)]">
            فقط کاربران واردشده می‌توانند در این جلسه حاضر شوند. LiveKit Cloud رایگان در صورت تنظیم
            کلیدها فعال می‌شود؛ بدون کلید، پیش‌نمایش محلی دوربین نمایش داده می‌شود.
          </p>
        </aside>
      </main>
    </div>
  );
}
