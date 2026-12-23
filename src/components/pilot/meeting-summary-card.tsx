"use client";

import { useMemo, useState } from "react";
import { talkApi, TalkApiError } from "@/lib/talk/api";
import { PILOT_COPY } from "@/lib/pilot/copy";
import type { PilotMeetingSummary } from "@/lib/pilot/types";
import { toLocaleDigits } from "@/lib/utils";

function formatTehran(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return null;
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(Math.floor(seconds % 60)).padStart(2, "0");
  return toLocaleDigits(`${mm}:${ss}`, "fa");
}

function formatLatency(ms: number): string {
  const seconds = (ms / 1000).toFixed(1);
  return toLocaleDigits(seconds, "fa");
}

export function summaryPlainText(summary: PilotMeetingSummary): string {
  const title = summary.meeting?.title ?? "خلاصه جلسه";
  const decisions = summary.decisions
    .map((item, index) => {
      const owner = item.ownerName ? ` — مسئول: ${item.ownerName}` : "";
      const due = item.dueOrCondition ? ` — ${item.dueOrCondition}` : "";
      return `${index + 1}. ${item.title}${owner}${due}`;
    })
    .join("\n");
  const open = summary.openDiscussions
    .map((item, index) => `${index + 1}. ${item.title}`)
    .join("\n");
  return [
    title,
    "",
    summary.executiveSummary,
    "",
    "تصمیم‌های قطعی:",
    decisions || "—",
    "",
    "بحث‌های باز:",
    open || "—",
  ].join("\n");
}

export function MeetingSummaryCard({
  summary,
  onUpdated,
  channelHref,
}: {
  summary: PilotMeetingSummary;
  onUpdated?: (next: PilotMeetingSummary) => void;
  channelHref?: (channelId: string, messageId: string | null) => string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [reported, setReported] = useState(false);

  const meeting = summary.meeting;
  const tehran = formatTehran(
    meeting?.endedAt || meeting?.startedAt || summary.createdAt,
  );
  const duration = formatDuration(meeting?.durationSeconds);
  const transferred = summary.transfer.transferred;
  const link =
    transferred && summary.transfer.channelId
      ? (channelHref?.(
          summary.transfer.channelId,
          summary.transfer.messageId,
        ) ??
        `/?channel=${summary.transfer.channelId}${
          summary.transfer.messageId
            ? `&message=${summary.transfer.messageId}`
            : ""
        }`)
      : null;

  const meta = useMemo(() => {
    const items: string[] = [];
    if (tehran) items.push(tehran);
    if (duration) items.push(`مدت جلسه: ${duration}`);
    if (meeting && meeting.participantCount > 0) {
      items.push(
        `${toLocaleDigits(meeting.participantCount, "fa")} شرکت‌کننده`,
      );
    }
    items.push(
      `تولید خلاصه: ${formatLatency(summary.generationLatencyMs)} ثانیه`,
    );
    return items;
  }, [duration, meeting, summary.generationLatencyMs, tehran]);

  async function transfer() {
    if (busy || transferred) return;
    setBusy(true);
    setError("");
    try {
      const next = await talkApi.transferSummary(
        summary.meetingId,
        meeting?.linkedChannelId ?? undefined,
      );
      onUpdated?.(next);
    } catch (err) {
      setError(
        err instanceof TalkApiError
          ? err.publicMessage || "انتقال به آساتاک انجام نشد."
          : "انتقال به آساتاک انجام نشد.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(summaryPlainText(summary));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("کپی متن انجام نشد.");
    }
  }

  async function submitReport() {
    setBusy(true);
    setError("");
    try {
      await talkApi.reportMeetingIssue(summary.meetingId, reportNote);
      setReported(true);
      setReportOpen(false);
      setReportNote("");
    } catch {
      setError("ثبت گزارش انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="pilot-summary" dir="rtl">
      <header className="pilot-summary-header">
        <div>
          <h2>{meeting?.title || "خلاصه جلسه"}</h2>
          <div className="pilot-meta">
            {meta.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </div>
        </div>
        <span className="pilot-live" data-mock={summary.isMock}>
          {summary.isMock ? "خروجی نمونه · غیرواقعی" : "خلاصه واقعی جلسه"}
        </span>
      </header>

      <div className="pilot-section-title">{PILOT_COPY.executiveSummary}</div>
      <div className="pilot-exec" dir="rtl">
        {summary.executiveSummary}
      </div>

      <div className="pilot-section-title">
        {PILOT_COPY.definiteDecisions}
        {summary.decisions.length
          ? ` (${toLocaleDigits(summary.decisions.length, "fa")} مورد)`
          : ""}
      </div>
      {summary.decisions.map((item, index) => (
        <div className="pilot-decision" key={item.id}>
          <div className="pilot-decision-top">
            <div className="pilot-decision-text">
              {toLocaleDigits(index + 1, "fa")}. {item.title}
            </div>
            <span className="pilot-status">{PILOT_COPY.definiteStatus}</span>
          </div>
          <div className="pilot-pills">
            {item.ownerName && (
              <span className="pilot-owner">مسئول: {item.ownerName}</span>
            )}
            {item.dueOrCondition && (
              <span className="pilot-due">{item.dueOrCondition}</span>
            )}
          </div>
        </div>
      ))}

      {summary.openDiscussions.length > 0 && (
        <div className="pilot-open">
          <div className="pilot-open-head">
            <span>{PILOT_COPY.openDiscussions}</span>
            <span className="pilot-open-badge">
              {PILOT_COPY.openDiscussionBadge}
            </span>
          </div>
          {summary.openDiscussions.map((item) => (
            <p key={item.id}>• {item.title}</p>
          ))}
        </div>
      )}

      {error && (
        <p className="pilot-alert pilot-alert-error" role="alert">
          {error}
        </p>
      )}
      {reported && (
        <p className="pilot-alert pilot-alert-ok">گزارش شما ثبت شد.</p>
      )}

      <footer className="pilot-footer">
        <div className="pilot-empty">
          {transferred && link ? (
            <a href={link} style={{ color: "#38bdf8" }}>
              مشاهده کارت ماندگار در کانال آساتاک
            </a>
          ) : (
            "آماده انتقال مستقیم به گفتگوی آساتاک"
          )}
        </div>
        <div className="pilot-footer-actions">
          <button
            type="button"
            className="pilot-ghost"
            onClick={() => void copyText()}
          >
            {copied ? "کپی شد" : PILOT_COPY.copyPersian}
          </button>
          <button
            type="button"
            className="pilot-ghost"
            onClick={() => setReportOpen(true)}
          >
            {PILOT_COPY.reportIssue}
          </button>
          {transferred && link ? (
            <a className="pilot-transfer" data-done="true" href={link}>
              {PILOT_COPY.transferred}
            </a>
          ) : (
            <button
              type="button"
              className="pilot-transfer"
              disabled={busy}
              onClick={() => void transfer()}
            >
              {PILOT_COPY.transfer}
            </button>
          )}
        </div>
      </footer>

      {reportOpen && (
        <div className="pilot-dialog-backdrop" role="dialog" aria-modal="true">
          <div className="pilot-dialog">
            <h3>{PILOT_COPY.reportIssue}</h3>
            <textarea
              value={reportNote}
              onChange={(event) => setReportNote(event.target.value)}
              placeholder="اگر خلاصه یا صدا مشکلی داشت، همین‌جا بنویسید."
            />
            <div className="pilot-footer-actions">
              <button
                type="button"
                className="pilot-ghost"
                onClick={() => setReportOpen(false)}
              >
                انصراف
              </button>
              <button
                type="button"
                className="pilot-cta"
                style={{ width: "auto", marginTop: 0 }}
                disabled={busy}
                onClick={() => void submitReport()}
              >
                ارسال گزارش
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
