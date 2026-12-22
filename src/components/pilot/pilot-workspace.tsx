"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { talkApi, TalkApiError } from "@/lib/talk/api";
import type {
  PilotChannel,
  PilotChannelMessage,
  PilotMeetingListItem,
  PilotMeetingSummary,
} from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import { LanguageChip } from "./language-chip";
import { MeetingSummaryCard } from "./meeting-summary-card";

type View =
  | { kind: "home" }
  | { kind: "meeting"; meetingId: string }
  | { kind: "channel"; channelId: string; messageId?: string | null };

export function PilotWorkspace({
  user,
  onLogout,
}: {
  user: User;
  onLogout: () => void;
}) {
  const params = useSearchParams();
  const [meetings, setMeetings] = useState<PilotMeetingListItem[]>([]);
  const [channels, setChannels] = useState<PilotChannel[]>([]);
  const [summary, setSummary] = useState<PilotMeetingSummary | null>(null);
  const [messages, setMessages] = useState<PilotChannelMessage[]>([]);
  const [channelTitle, setChannelTitle] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ kind: "home" });

  const loadLists = useCallback(async () => {
    const [meetingRes, channelRes] = await Promise.all([
      talkApi.meetings(),
      talkApi.channels(),
    ]);
    setMeetings(meetingRes.meetings);
    setChannels(channelRes.channels);
    return { meetings: meetingRes.meetings, channels: channelRes.channels };
  }, []);

  const openMeeting = useCallback(async (meetingId: string) => {
    setError("");
    setView({ kind: "meeting", meetingId });
    try {
      setSummary(await talkApi.meetingSummary(meetingId));
    } catch (err) {
      setSummary(null);
      setError(
        err instanceof TalkApiError && err.status === 404
          ? "خلاصه این جلسه هنوز آماده نشده است."
          : "بارگذاری خلاصه جلسه انجام نشد.",
      );
    }
  }, []);

  const openChannel = useCallback(
    async (channelId: string, messageId?: string | null) => {
      setError("");
      setView({ kind: "channel", channelId, messageId });
      try {
        const data = await talkApi.channelMessages(channelId);
        setChannelTitle(data.channel.title);
        setMessages(data.messages);
        const target =
          (messageId &&
            data.messages.find((item) => item.id === messageId)) ||
          data.messages.find((item) => item.messageType === "meeting_summary_card");
        const meetingId =
          typeof target?.metadata?.meetingId === "string"
            ? target.metadata.meetingId
            : null;
        if (meetingId) {
          setSummary(await talkApi.meetingSummary(meetingId));
        } else {
          setSummary(null);
        }
      } catch {
        setMessages([]);
        setSummary(null);
        setError("بارگذاری کانال آساتاک انجام نشد.");
      }
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const lists = await loadLists();
        if (!alive) return;
        const channelId = params.get("channel");
        const meetingId = params.get("meeting");
        const messageId = params.get("message");
        if (channelId) {
          await openChannel(channelId, messageId);
        } else if (meetingId) {
          await openMeeting(meetingId);
        } else {
          const latest = lists.meetings.find((item) => item.summaryId);
          if (latest) await openMeeting(latest.id);
        }
      } catch {
        if (alive) setError("بارگذاری فضای پایلوت انجام نشد.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadLists, openChannel, openMeeting, params]);

  const channelHref = useCallback((channelId: string, messageId: string | null) => {
    const search = new URLSearchParams({ channel: channelId });
    if (messageId) search.set("message", messageId);
    return `/?${search.toString()}`;
  }, []);

  const heading = useMemo(() => {
    if (view.kind === "channel") return channelTitle || "کانال آساتاک";
    if (view.kind === "meeting") return "خلاصه پایان جلسه";
    return "فضای پایلوت آساتاک";
  }, [channelTitle, view.kind]);

  return (
    <div className="pilot-root">
      <div className="pilot-shell" style={{ width: "min(1180px, calc(100% - 32px))" }}>
        <header className="pilot-topbar">
          <div className="pilot-brand">
            <div className="pilot-logo">آ</div>
            <div>
              <strong>آساتاک · آسامیت</strong>
              <span>{user.displayName}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <LanguageChip />
            <button type="button" className="pilot-ghost" onClick={onLogout}>
              خروج
            </button>
          </div>
        </header>

        <div className="pilot-workspace">
          <aside className="pilot-side">
            <h2>جلسه‌ها</h2>
            {meetings.length === 0 && (
              <p className="pilot-empty">جلسه‌ای برای نمایش وجود ندارد.</p>
            )}
            {meetings.map((meeting) => (
              <button
                key={meeting.id}
                type="button"
                className="pilot-nav-btn"
                data-active={
                  view.kind === "meeting" && view.meetingId === meeting.id
                }
                onClick={() => void openMeeting(meeting.id)}
              >
                {meeting.title}
              </button>
            ))}
            <h2 style={{ marginTop: 18 }}>کانال‌های آساتاک</h2>
            {channels.length === 0 && (
              <p className="pilot-empty">کانالی برای نمایش وجود ندارد.</p>
            )}
            {channels.map((channel) => (
              <button
                key={channel.id}
                type="button"
                className="pilot-nav-btn"
                data-active={
                  view.kind === "channel" && view.channelId === channel.id
                }
                onClick={() => void openChannel(channel.id)}
              >
                {channel.title}
              </button>
            ))}
          </aside>

          <section>
            <h1 className="pilot-title" style={{ marginBottom: 12 }}>
              {heading}
            </h1>
            {loading && <p className="pilot-empty">در حال بارگذاری…</p>}
            {error && (
              <p className="pilot-alert pilot-alert-error" role="alert">
                {error}
              </p>
            )}
            {view.kind === "channel" &&
              messages
                .filter((item) => item.messageType !== "meeting_summary_card")
                .map((item) => (
                  <div
                    key={item.id}
                    className="pilot-msg"
                    id={`message-${item.id}`}
                    dir="rtl"
                  >
                    {item.body}
                  </div>
                ))}
            {summary && (
              <div
                id={
                  summary.transfer.messageId
                    ? `message-${summary.transfer.messageId}`
                    : undefined
                }
              >
                <MeetingSummaryCard
                  summary={summary}
                  channelHref={channelHref}
                  onUpdated={(next) => {
                    setSummary(next);
                    void loadLists();
                    if (next.transfer.channelId) {
                      const href = channelHref(
                        next.transfer.channelId,
                        next.transfer.messageId,
                      );
                      window.history.replaceState(null, "", href);
                    }
                  }}
                />
              </div>
            )}
            {!loading && !summary && !error && view.kind === "home" && (
              <p className="pilot-empty">
                پس از پایان جلسه، خلاصه فارسی و تصمیم‌ها اینجا نمایش داده می‌شود.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
