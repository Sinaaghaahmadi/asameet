"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { talkApi, TalkApiError } from "@/lib/talk/api";
import type {
  PilotChannel,
  PilotChannelMessage,
  PilotMeetingDetail,
  PilotMeetingListItem,
  PilotMeetingSummary,
} from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import { LanguageChip } from "./language-chip";
import { MeetingSummaryCard } from "./meeting-summary-card";
import { PilotMeetingRoom } from "./pilot-meeting-room";

type View =
  | { kind: "home" }
  | { kind: "meeting"; meetingId: string }
  | { kind: "room"; meeting: PilotMeetingDetail }
  | { kind: "channel"; channelId: string; messageId?: string | null };

function absoluteJoinUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export function PilotWorkspace({
  user,
  onLogout,
  joinRef,
}: {
  user: User;
  onLogout: () => void;
  joinRef?: string;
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
  const [busy, setBusy] = useState(false);
  const [createdLink, setCreatedLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [channelDraft, setChannelDraft] = useState("");
  const [newChannelTitle, setNewChannelTitle] = useState("");
  const [channelFormOpen, setChannelFormOpen] = useState(false);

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
    setCreatedLink("");
    try {
      const detail = await talkApi.meeting(meetingId);
      if (
        detail.meeting.status === "live" ||
        detail.meeting.status === "scheduled"
      ) {
        const joined = await talkApi.joinMeeting({ meetingId });
        setView({ kind: "room", meeting: joined.meeting });
        setSummary(null);
        return;
      }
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
    } catch (err) {
      setError(
        err instanceof TalkApiError
          ? err.publicMessage || "ورود به جلسه انجام نشد."
          : "ورود به جلسه انجام نشد.",
      );
    }
  }, []);

  const openChannel = useCallback(
    async (channelId: string, messageId?: string | null) => {
      setError("");
      setCreatedLink("");
      setView({ kind: "channel", channelId, messageId });
      try {
        const data = await talkApi.channelMessages(channelId);
        setChannelTitle(data.channel.title);
        setMessages(data.messages);
        const target =
          (messageId && data.messages.find((item) => item.id === messageId)) ||
          data.messages.find(
            (item) => item.messageType === "meeting_summary_card",
          );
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

  const enterJoin = useCallback(
    async (roomCode: string) => {
      setError("");
      try {
        const joined = await talkApi.joinMeeting({ roomCode });
        setView({ kind: "room", meeting: joined.meeting });
        setCreatedLink(absoluteJoinUrl(joined.meeting.joinPath));
        await loadLists();
      } catch (err) {
        setError(
          err instanceof TalkApiError
            ? err.publicMessage || "پیوستن به جلسه انجام نشد."
            : "پیوستن به جلسه انجام نشد.",
        );
      }
    },
    [loadLists],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const lists = await loadLists();
        if (!alive) return;
        const joinCode = (params.get("join") || joinRef || "").trim();
        const channelId = params.get("channel");
        const meetingId = params.get("meeting");
        const messageId = params.get("message");
        if (joinCode) {
          await enterJoin(joinCode);
        } else if (channelId) {
          await openChannel(channelId, messageId);
        } else if (meetingId) {
          await openMeeting(meetingId);
        } else {
          const live = lists.meetings.find(
            (item) => item.status === "live" || item.status === "scheduled",
          );
          if (live) {
            setView({ kind: "home" });
          }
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
  }, [enterJoin, joinRef, loadLists, openChannel, openMeeting, params]);

  useEffect(() => {
    if (view.kind !== "channel") return;
    const id = window.setInterval(() => {
      void talkApi
        .channelMessages(view.channelId)
        .then((data) => setMessages(data.messages))
        .catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(id);
  }, [view]);

  const channelHref = useCallback(
    (channelId: string, messageId: string | null) => {
      const search = new URLSearchParams({ channel: channelId });
      if (messageId) search.set("message", messageId);
      return `/?${search.toString()}`;
    },
    [],
  );

  const heading = useMemo(() => {
    if (view.kind === "channel") return channelTitle || "کانال آساتاک";
    if (view.kind === "meeting") return "خلاصه پایان جلسه";
    if (view.kind === "room") return view.meeting.title;
    return "فضای پایلوت آساتاک";
  }, [channelTitle, view]);

  async function createMeeting() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await talkApi.createMeeting();
      const link = absoluteJoinUrl(result.meeting.joinPath);
      setCreatedLink(link);
      await loadLists();
      setView({ kind: "room", meeting: result.meeting });
      window.history.replaceState(null, "", result.meeting.joinPath);
    } catch (err) {
      setError(
        err instanceof TalkApiError
          ? err.publicMessage || "ساخت جلسه انجام نشد."
          : "ساخت جلسه انجام نشد.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyCreatedLink() {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("کپی لینک انجام نشد.");
    }
  }

  async function createChannel(event: FormEvent) {
    event.preventDefault();
    const title = newChannelTitle.trim();
    if (!title || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await talkApi.createChannel(title);
      setNewChannelTitle("");
      setChannelFormOpen(false);
      await loadLists();
      await openChannel(result.channel.id);
    } catch (err) {
      setError(
        err instanceof TalkApiError
          ? err.publicMessage || "ساخت کانال انجام نشد."
          : "ساخت کانال انجام نشد.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function sendChannel(event: FormEvent) {
    event.preventDefault();
    if (view.kind !== "channel") return;
    const body = channelDraft.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const result = await talkApi.sendChannelMessage(view.channelId, body);
      setMessages((current) => [...current, result.message]);
      setChannelDraft("");
    } catch {
      setError("ارسال پیام انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  if (view.kind === "room") {
    return (
      <div className="pilot-root">
        <div
          className="pilot-shell"
          style={{ width: "min(1180px, calc(100% - 32px))" }}
        >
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
          <PilotMeetingRoom
            user={user}
            meeting={view.meeting}
            onEnded={(nextSummary, meetingId) => {
              setSummary(nextSummary);
              setView({ kind: "meeting", meetingId });
              void loadLists();
              window.history.replaceState(null, "", `/?meeting=${meetingId}`);
            }}
            onLeft={() => {
              setView({ kind: "home" });
              void loadLists();
              window.history.replaceState(null, "", "/");
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="pilot-root">
      <div
        className="pilot-shell"
        style={{ width: "min(1180px, calc(100% - 32px))" }}
      >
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

        <div className="pilot-hero-actions">
          <button
            type="button"
            className="pilot-cta pilot-cta-inline"
            disabled={busy}
            onClick={() => void createMeeting()}
          >
            ساخت / شروع جلسه جدید
          </button>
          <button
            type="button"
            className="pilot-ghost"
            onClick={() => setChannelFormOpen((value) => !value)}
          >
            ساخت کانال جدید
          </button>
        </div>

        {createdLink && (
          <div className="pilot-join-banner">
            <div>
              لینک ورود نفر دوم:
              <code dir="ltr">{createdLink}</code>
            </div>
            <button
              type="button"
              className="pilot-cta pilot-cta-inline"
              onClick={() => void copyCreatedLink()}
            >
              {copied ? "کپی شد" : "کپی لینک ورود"}
            </button>
          </div>
        )}

        <div className="pilot-workspace">
          <aside className="pilot-side">
            <h2>جلسه‌ها</h2>
            <button
              type="button"
              className="pilot-cta"
              style={{ marginTop: 0, marginBottom: 12 }}
              disabled={busy}
              onClick={() => void createMeeting()}
            >
              ساخت / شروع جلسه جدید
            </button>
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
                {meeting.status === "live" ? " · زنده" : ""}
                {meeting.roomCode ? ` · ${meeting.roomCode}` : ""}
              </button>
            ))}
            <h2 style={{ marginTop: 18 }}>کانال‌های آساتاک</h2>
            <button
              type="button"
              className="pilot-ghost"
              style={{ width: "100%", marginBottom: 10 }}
              onClick={() => setChannelFormOpen(true)}
            >
              ساخت کانال جدید
            </button>
            {channelFormOpen && (
              <form
                className="pilot-composer"
                onSubmit={(event) => void createChannel(event)}
              >
                <input
                  className="pilot-input"
                  value={newChannelTitle}
                  onChange={(event) => setNewChannelTitle(event.target.value)}
                  placeholder="عنوان کانال"
                />
                <button
                  className="pilot-cta pilot-cta-inline"
                  type="submit"
                  disabled={busy}
                >
                  ایجاد
                </button>
              </form>
            )}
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
            {view.kind === "home" && !loading && (
              <div className="pilot-home-card">
                <p className="pilot-empty">
                  برای شروع پایلوت دو نفره، جلسه جدید بسازید و لینک ورود را برای
                  نفر دوم بفرستید. پس از پایان جلسه، خلاصه فارسی و تصمیم‌ها
                  همین‌جا نمایش داده می‌شود.
                </p>
                <button
                  type="button"
                  className="pilot-cta"
                  disabled={busy}
                  onClick={() => void createMeeting()}
                >
                  ساخت / شروع جلسه جدید
                </button>
              </div>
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
                    <strong>{item.senderName || "سیستم"}: </strong>
                    {item.body}
                  </div>
                ))}
            {view.kind === "channel" && (
              <form
                className="pilot-composer"
                onSubmit={(event) => void sendChannel(event)}
              >
                <input
                  className="pilot-input"
                  value={channelDraft}
                  onChange={(event) => setChannelDraft(event.target.value)}
                  placeholder="پیام کانال را بنویسید"
                />
                <button
                  className="pilot-cta pilot-cta-inline"
                  type="submit"
                  disabled={busy || !channelDraft.trim()}
                >
                  ارسال
                </button>
              </form>
            )}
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
          </section>
        </div>
      </div>
    </div>
  );
}
