"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { talkApi, TalkApiError } from "@/lib/talk/api";
import { AUTH_ERROR_MESSAGES, PILOT_COPY } from "@/lib/pilot/copy";
import { isEmailAddress, normalizeOtpInput } from "@/lib/pilot/digits";
import type { User } from "@/lib/types";
import { LanguageChip } from "./language-chip";

type Step = "email" | "otp";

function deviceType(): "desktop" | "mobile" | "tablet" {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablet";
  if (/mobi|android|iphone/.test(ua)) return "mobile";
  return "desktop";
}

function errorText(error: unknown): string {
  if (error instanceof TalkApiError) {
    return (
      error.publicMessage ||
      AUTH_ERROR_MESSAGES[error.code] ||
      "ورود انجام نشد. دوباره تلاش کنید."
    );
  }
  return "ارتباط برقرار نشد. دوباره تلاش کنید.";
}

export function PilotLogin({ onLogin }: { onLogin: (user: User) => void }) {
  const params = useSearchParams();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [previewMagicLink, setPreviewMagicLink] = useState<string | null>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const submitting = useRef(false);

  const callbackError = useMemo(() => {
    const raw = params.get("auth_error") || params.get("error");
    if (!raw) return "";
    return AUTH_ERROR_MESSAGES[raw] || PILOT_COPY.expired;
  }, [params]);

  useEffect(() => {
    if (callbackError) setError(callbackError);
  }, [callbackError]);

  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    void talkApi.track({
      eventName: "landing_or_invite_viewed",
      utmSource: search.get("utm_source"),
      utmMedium: search.get("utm_medium"),
      utmCampaign: search.get("utm_campaign"),
      referrer: document.referrer,
      lang: "fa",
      properties: {
        page_type: window.location.pathname.startsWith("/meet/")
          ? "meet"
          : "landing",
      },
    });
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (step === "otp") otpRef.current?.focus();
  }, [step]);

  async function requestCode() {
    const normalized = email.trim().toLowerCase();
    if (!isEmailAddress(normalized) || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await talkApi.emailRequest(normalized);
      setEmail(result.email);
      setPreviewOtp(result.previewOtp ?? null);
      setPreviewMagicLink(result.previewMagicLink ?? null);
      setCode("");
      setCooldown(60);
      setStep("otp");
    } catch (err) {
      setPreviewOtp(null);
      setPreviewMagicLink(null);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(nextCode: string) {
    if (nextCode.length !== 6 || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await talkApi.emailVerify(email, nextCode, deviceType());
      onLogin(result.user);
    } catch (err) {
      setCode("");
      setError(errorText(err));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function onEmailSubmit(event: FormEvent) {
    event.preventDefault();
    void requestCode();
  }

  function onOtpChange(value: string) {
    const next = normalizeOtpInput(value);
    setCode(next);
    if (next.length === 6) void verify(next);
  }

  const cooldownLabel = `00:${String(cooldown).padStart(2, "0")}`;

  return (
    <div className="pilot-root">
      <div className="pilot-shell">
        <header className="pilot-topbar">
          <div className="pilot-brand">
            <div className="pilot-logo">آ</div>
            <div>
              <strong>آساتاک · آسامیت</strong>
              <span>ورود دعوت‌نامه‌ای پایلوت</span>
            </div>
          </div>
          <LanguageChip />
        </header>

        <div className="pilot-login-wrap">
          <section className="pilot-card" aria-label={PILOT_COPY.loginTitle}>
            <div className="pilot-brand">
              <div className="pilot-logo">آ</div>
              <div>
                <strong>آساتاک · آسامیت</strong>
                <span>نسخه پایلوت دعوت‌نامه‌ای</span>
              </div>
            </div>
            <div className="pilot-badge">{PILOT_COPY.pilotBadge}</div>

            {step === "email" ? (
              <form className="pilot-login-form" onSubmit={onEmailSubmit}>
                <h1 className="pilot-title">{PILOT_COPY.loginTitle}</h1>
                <p className="pilot-sub">{PILOT_COPY.loginSubtitle}</p>
                <label className="pilot-label" htmlFor="pilot-email">
                  {PILOT_COPY.emailLabel}
                </label>
                <input
                  id="pilot-email"
                  className="pilot-input pilot-input-ltr"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  dir="ltr"
                  value={email}
                  disabled={busy}
                  placeholder="name@company.com"
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError("");
                  }}
                />
                {error && (
                  <p className="pilot-alert pilot-alert-error" role="alert">
                    {error}
                  </p>
                )}
                <div className="pilot-cta-dock">
                  <button
                    className="pilot-cta"
                    type="submit"
                    disabled={busy || !isEmailAddress(email)}
                  >
                    {PILOT_COPY.sendCta}
                  </button>
                </div>
              </form>
            ) : (
              <form
                className="pilot-login-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void verify(code);
                }}
              >
                <h1 className="pilot-title">{PILOT_COPY.otpTitle}</h1>
                <p className="pilot-sub">
                  {PILOT_COPY.sentNotice} {PILOT_COPY.validityHint}
                </p>
                <p className="pilot-alert pilot-alert-ok">
                  کد و لینک ورود به <strong dir="ltr">{email}</strong> ارسال شد.
                </p>
                <label className="pilot-label" htmlFor="pilot-otp">
                  {PILOT_COPY.otpLabel}
                </label>
                <input
                  ref={otpRef}
                  id="pilot-otp"
                  className="pilot-input pilot-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  dir="ltr"
                  maxLength={6}
                  value={code}
                  disabled={busy}
                  placeholder="••••••"
                  onChange={(event) => onOtpChange(event.target.value)}
                  onPaste={(event) => {
                    event.preventDefault();
                    onOtpChange(event.clipboardData.getData("text"));
                  }}
                />
                {error && (
                  <p className="pilot-alert pilot-alert-error" role="alert">
                    {error}
                  </p>
                )}
                {previewOtp && (
                  <div className="pilot-preview">
                    <div>{PILOT_COPY.previewBanner}</div>
                    <div>
                      کد پیش‌نمایش: <strong dir="ltr">{previewOtp}</strong>
                    </div>
                    {previewMagicLink && (
                      <div>
                        <a href={previewMagicLink}>ورود با لینک پیش‌نمایش</a>
                      </div>
                    )}
                  </div>
                )}
                <div className="pilot-cta-dock">
                  <button
                    className="pilot-cta"
                    type="submit"
                    disabled={busy || code.length !== 6}
                  >
                    {PILOT_COPY.verifyCta}
                  </button>
                </div>
                <div className="pilot-hint">
                  {PILOT_COPY.spamHint}{" "}
                  {cooldown > 0 ? (
                    <>
                      ارسال مجدد تا <strong dir="ltr">{cooldownLabel}</strong>{" "}
                      دیگر
                    </>
                  ) : (
                    <button
                      type="button"
                      className="pilot-linkish"
                      disabled={busy}
                      onClick={() => void requestCode()}
                    >
                      {PILOT_COPY.resend}
                    </button>
                  )}{" "}
                  ·{" "}
                  <button
                    type="button"
                    className="pilot-linkish"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError("");
                      setPreviewOtp(null);
                      setPreviewMagicLink(null);
                    }}
                  >
                    {PILOT_COPY.changeEmail}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
