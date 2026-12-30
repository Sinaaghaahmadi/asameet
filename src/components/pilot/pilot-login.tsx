"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { normalizeOtpInput } from "@/lib/pilot/digits";
import { talkApi, TalkApiError } from "@/lib/talk/api";
import type { User } from "@/lib/types";
import { googleAuthAdapter } from "@/lib/v4/adapters";
import type { CharacterMood } from "@/lib/v4/character-machine";
import { ASA_VERSION } from "@/lib/v4/version";
import { AsaDuo } from "@/components/v4/asa-character";
import { AsaWordmark, IconGlobe, IconGoogle } from "@/components/v4/asa-icons";

export function PilotLogin({ onLogin }: { onLogin: (user: User) => void }) {
  const { locale, setLocale } = useI18n();
  const isFa = locale === "fa";

  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [code, setCode] = useState("");
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleDemoNote, setGoogleDemoNote] = useState("");
  const [duoMoodA, setDuoMoodA] = useState<CharacterMood>("idle");
  const [duoMoodB, setDuoMoodB] = useState<CharacterMood>("idle");
  const typingTimer = useRef<number | null>(null);

  useEffect(() => {
    void talkApi.track({ eventName: "landing_or_invite_viewed" }).catch(() => undefined);
    return () => {
      if (typingTimer.current) window.clearTimeout(typingTimer.current);
    };
  }, []);

  function onFieldTyping() {
    setDuoMoodA("typing");
    setDuoMoodB("listening");
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => {
      setDuoMoodA("idle");
      setDuoMoodB("idle");
    }, 1500);
  }

  async function handleGoogleDemo() {
    setError("");
    setBusy(true);
    try {
      const res = await googleAuthAdapter.startSignIn();
      setGoogleDemoNote(isFa ? res.messageFa : res.messageEn);
      if (!email.trim()) setEmail(res.suggestedDemoEmail);
      setDuoMoodA("wave");
      setDuoMoodB("happy");
      window.setTimeout(() => {
        setDuoMoodA("idle");
        setDuoMoodB("idle");
      }, 1800);
    } finally {
      setBusy(false);
    }
  }

  async function requestCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setGoogleDemoNote("");
    const clean = email.trim().toLowerCase();
    if (!clean || !clean.includes("@")) {
      setError(isFa ? "لطفاً یک ایمیل معتبر وارد کنید." : "Please enter a valid email address.");
      setDuoMoodA("sorry");
      setDuoMoodB("sorry");
      return;
    }
    setBusy(true);
    try {
      const res = await talkApi.emailRequest(clean);
      setStep("code");
      const pc = res.previewOtp ?? null;
      setPreviewCode(pc);
      setNotice(
        pc
          ? isFa
            ? "کد ورود پیش‌نمایش آماده است. می‌توانید همین کد را وارد کنید."
            : "Preview OTP code is ready below."
          : isFa
            ? "کد یک‌بارمصرف به ایمیل شما ارسال شد."
            : "A one-time code was sent to your email.",
      );
      setDuoMoodA("happy");
      setDuoMoodB("listening");
      window.setTimeout(() => {
        setDuoMoodA("idle");
        setDuoMoodB("idle");
      }, 1600);
    } catch (err) {
      const msg =
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "ارسال کد انجام نشد. دوباره تلاش کنید."
            : "Could not send code. Please try again.";
      setError(msg);
      setDuoMoodA("sorry");
      setDuoMoodB("sorry");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: FormEvent) {
    e.preventDefault();
    setError("");
    const cleanCode = normalizeOtpInput(code);
    if (cleanCode.length < 4) {
      setError(isFa ? "کد ۶ رقمی را کامل وارد کنید." : "Enter the 6-digit code.");
      setDuoMoodA("sorry");
      setDuoMoodB("sorry");
      return;
    }
    setBusy(true);
    try {
      const res = await talkApi.emailVerify(email.trim().toLowerCase(), cleanCode);
      setDuoMoodA("celebrate");
      setDuoMoodB("happy");
      onLogin(res.user);
    } catch (err) {
      const msg =
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "کد اشتباه یا منقضی است."
            : "Invalid or expired code.";
      setError(msg);
      setDuoMoodA("sorry");
      setDuoMoodB("sorry");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="asa4-signin asa4-page-enter" dir={isFa ? "rtl" : "ltr"}>
      {/* Left / Stage Brand Pane (one primary character moment: Tali & Milo duo) */}
      <section className="asa4-signin-stage">
        <div className="flex justify-end">
          <div className="asa4-signin-float-card asa4-card-enter">
            <div className="flex items-center gap-2 text-xs font-bold text-[#17282C]">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FDE6DE] text-[#C9442F]">
                {isFa ? "س" : "S"}
              </span>
              <span>{isFa ? "سارا" : "Sara"}</span>
            </div>
            <p className="mt-1 text-xs text-[#6E7A7B]">
              {isFa ? "یک ایده برای صفحهٔ اصلی دارم." : "I have an idea for the home screen."}
            </p>
          </div>
        </div>

        <div className="my-6 flex flex-col items-center justify-center gap-5">
          <AsaDuo size={280} moodA={duoMoodA} moodB={duoMoodB} />
          <div className="asa4-signin-live-pill">
            <span className="inline-block h-2 w-2 rounded-full bg-[#2FA36B]" />
            <span>{isFa ? "جلسهٔ طراحی" : "Design review"}</span>
            <span className="text-xs font-normal text-[#6E7A7B]">
              {isFa ? "زنده" : "Live"}
            </span>
          </div>
        </div>

        <div className="relative z-10">
          <h2 className="asa4-display text-3xl text-[#FFFBF6]">
            {isFa ? "گفتگو ادامه دارد." : "The conversation continues."}
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#FFFBF6]/75">
            {isFa
              ? "ایده در آساتاک شروع می‌شود، در آسامیت به جلسه می‌رسد و نتیجه‌اش برمی‌گردد."
              : "Ideas start in AsaTalk, turn into meetings in AsaMeet, and outcomes come right back."}
          </p>
        </div>
      </section>

      {/* Right / Auth Form Pane */}
      <section className="asa4-signin-form-pane">
        <div className="flex items-center justify-between">
          <AsaWordmark entry="brand" />
          <span className="asa4-mono rounded-full border border-[#EADFD2] bg-[#F7EFE6] px-2.5 py-1 text-[11px] text-[#6E7A7B]">
            {ASA_VERSION}
          </span>
        </div>

        <div className="asa4-signin-box">
          <h1 className="asa4-display text-[28px] text-[#17282C]">
            {isFa ? "به آسا خوش آمدید" : "Welcome to Asa"}
          </h1>
          <p className="mt-1.5 text-sm text-[#6E7A7B]">
            {isFa
              ? "با یک حساب به آساتاک و آسامیت دسترسی دارید."
              : "One account for AsaTalk and AsaMeet."}
          </p>

          <button
            type="button"
            onClick={() => void handleGoogleDemo()}
            disabled={busy}
            className="asa4-btn asa4-btn-ghost mt-6 w-full !rounded-[14px] !py-3"
            data-testid="google-signin-btn"
          >
            <IconGoogle size={18} />
            <span>{isFa ? "ادامه با گوگل" : "Continue with Google"}</span>
          </button>

          {googleDemoNote && (
            <div
              className="mt-3 rounded-xl border border-[#F2B84B]/50 bg-[#FDF1D6] px-3.5 py-2.5 text-xs text-[#17282C]"
              data-testid="google-demo-notice"
            >
              {googleDemoNote}
            </div>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-[#6E7A7B]">
            <span className="h-px flex-1 bg-[#EADFD2]" />
            <span>{isFa ? "یا با ایمیل ادامه دهید" : "or continue with email"}</span>
            <span className="h-px flex-1 bg-[#EADFD2]" />
          </div>

          {step === "email" ? (
            <form onSubmit={(e) => void requestCode(e)} className="space-y-3">
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  onFieldTyping();
                }}
                placeholder="name@company.com"
                autoComplete="email"
                className="asa4-input"
                data-testid="email-input"
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="asa4-btn asa4-btn-ink w-full !rounded-[14px] !py-3"
                data-testid="request-otp-btn"
              >
                {busy
                  ? isFa
                    ? "در حال ارسال..."
                    : "Sending..."
                  : isFa
                    ? "ادامه با ایمیل"
                    : "Continue with email"}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void verifyCode(e)} className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#6E7A7B]">
                <span dir="ltr" className="asa4-mono font-medium text-[#17282C]">
                  {email}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setCode("");
                    setError("");
                    setDuoMoodA("idle");
                    setDuoMoodB("idle");
                  }}
                  className="font-semibold text-[#24697A] hover:underline"
                >
                  {isFa ? "تغییر ایمیل" : "Change email"}
                </button>
              </div>

              {previewCode && (
                <div
                  className="flex items-center justify-between rounded-xl border border-[#24697A]/25 bg-[#DDEDEE] px-3.5 py-2.5 text-xs text-[#123F4B]"
                  data-testid="preview-otp-box"
                >
                  <span>{isFa ? "کد پیش‌نمایش:" : "Preview code:"}</span>
                  <button
                    type="button"
                    onClick={() => setCode(previewCode)}
                    className="asa4-mono rounded-lg bg-white px-2.5 py-1 text-sm font-bold text-[#123F4B] shadow-xs"
                    data-testid="preview-otp-code"
                  >
                    {previewCode}
                  </button>
                </div>
              )}

              {notice && <p className="text-xs text-[#24697A]">{notice}</p>}

              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  onFieldTyping();
                }}
                placeholder={isFa ? "کد ۶ رقمی" : "6-digit code"}
                className="asa4-input asa4-mono text-center text-lg tracking-[0.25em]"
                data-testid="otp-input"
                autoFocus
                required
              />
              <button
                type="submit"
                disabled={busy}
                className="asa4-btn asa4-btn-coral w-full !rounded-[14px] !py-3"
                data-testid="verify-otp-btn"
              >
                {busy
                  ? isFa
                    ? "در حال بررسی..."
                    : "Verifying..."
                  : isFa
                    ? "ورود به آسا"
                    : "Sign in to Asa"}
              </button>
            </form>
          )}

          {error && (
            <div
              className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#D9433B]/30 bg-[#FDE6DE] px-3.5 py-2.5 text-xs text-[#C9442F]"
              role="alert"
              data-testid="login-error"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setDuoMoodA("idle");
                  setDuoMoodB("idle");
                }}
                className="font-bold underline"
              >
                {isFa ? "تلاش دوباره" : "Retry"}
              </button>
            </div>
          )}

          <p className="mt-4 text-[11.5px] leading-relaxed text-[#6E7A7B]">
            {isFa
              ? "ورود با گوگل فقط نام و ایمیل شما را می‌گیرد. اتصال تقویم جداگانه و اختیاری است."
              : "Google sign-in only reads your name and email. Calendar sync is separate and optional."}
          </p>
        </div>

        <div className="flex items-center justify-between text-xs text-[#6E7A7B]">
          <button
            type="button"
            onClick={() => setLocale(isFa ? "en" : "fa")}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-[#F7EFE6]"
            data-testid="login-lang-toggle"
          >
            <IconGlobe size={14} />
            <span>{isFa ? "فارسی · English" : "English · فارسی"}</span>
          </button>
          <span>asa · {ASA_VERSION}</span>
        </div>
      </section>
    </div>
  );
}
