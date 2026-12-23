"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "next/navigation";
import { talkApi, TalkApiError } from "@/lib/talk/api";
import { PilotMeetingSession } from "@/lib/talk/pilot-meeting-session";
import type {
  PilotChannel,
  PilotChannelMessage,
  PilotMeetingDetail,
  PilotMeetingListItem,
  PilotMeetingMemory,
  PilotMeetingSummary,
} from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import { LanguageChip } from "./language-chip";
import { MeetingLobby } from "./meeting-lobby";
import { MeetingMemoryCard } from "./meeting-memory-card";
import { MeetingPip } from "./meeting-pip";
import { MeetingSummaryCard } from "./meeting-summary-card";
import { PilotMeetingRoom } from "./pilot-meeting-room";

type View =
  | { kind: "home" }
  | { kind: "meeting"; meetingId: string }
  | { kind: "lobby"; meeting: PilotMeetingDetail; rejoin?: boolean }
  | { kind: "room"; meeting: PilotMeetingDetail }
  | { kind: "left"; meeting: PilotMeetingDetail }
  | { kind: "channel"; channelId: string; messageId?: string | null };

const ACTIVE_KEY = "asa-active-meeting";

function isAdmin(user: User) {
  return (
    user.role === "admin" ||
    (user.email ?? "").trim().toLowerCase() === "sinaaghaahmadi@gmail.com"
  );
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
  const sessionRef = useRef<PilotMeetingSession | null>(null);
  const [meetings, setMeetings] = useState<PilotMeetingListItem[]>([]);
  const [channels, setChannels] = useState<PilotChannel[]>([]);
  const [summary, setSummary] = useState<PilotMeetingSummary | null>(null);
  const [memory, setMemory] = useState<PilotMeetingMemory | null>(null);
  const [messages, setMessages] = useState<PilotChannelMessage[]>([]);
  const [channelTitle, setChannelTitle] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>({ kind: "home" });
  const [busy, setBusy] = useState(false);
  const [channelDraft, setChannelDraft] = useState("");
  const [newChannelTitle, setNewChannelTitle] = useState("");
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState(true);
  const [activeMeeting, setActiveMeeting] = useState<PilotMeetingDetail | null>(
    null,
  );

  const loadLists = useCallback(async () => {
    const [meetingRes, channelRes] = await Promise.all([
      talkApi.meetings(),
      talkApi.channels(),
    ]);
    setMeetings(meetingRes.meetings);
    setChannels(channelRes.channels);
    return { meetings: meetingRes.meetings, channels: channelRes.channels };
  }, []);

  const openChannel = useCallback(
    async (channelId: string, messageId?: string | null) => {
      setError("");
      setView({ kind: "channel", channelId, messageId });
      if (sessionRef.current) {
        void talkApi.track({
          eventName: "pip_docked",
          roomId: sessionRef.current.meeting.id,
          channelId,
          properties: { target_view: "channel" },
        });
      }
      try {
        const data = await talkApi.channelMessages(channelId);
        setChannelTitle(data.channel.title);
        setMessages(data.messages);
        const card = data.messages.find(
          (item) => item.messageType === "meeting_summary_card",
        );
        const meetingId =
          typeof card?.metadata?.meetingId === "string"
            ? card.metadata.meetingId
            : null;
        if (meetingId) {
          setSummary(await talkApi.meetingSummary(meetingId).catch(() => null));
          setMemory(await talkApi.meetingMemory(meetingId).catch(() => null));
        } else {
          setSummary(null);
          setMemory(null);
        }
      } catch {
        setMessages([]);
        setError("بارگذاری کانال آساتاک انجام نشد.");
      }
    },
    [],
  );

  const openMeeting = useCallback(async (meetingId: string) => {
    setError("");
    try {
      const detail = await talkApi.meeting(meetingId);
      if (
        detail.meeting.status === "live" ||
        detail.meeting.status === "scheduled"
      ) {
        setView({ kind: "lobby", meeting: detail.meeting, rejoin: true });
        return;
      }
      setView({ kind: "meeting", meetingId });
      setSummary(await talkApi.meetingSummary(meetingId).catch(() => null));
      setMemory(await talkApi.meetingMemory(meetingId).catch(() => null));
    } catch (err) {
      setError(
        err instanceof TalkApiError
          ? err.publicMessage || "ورود به جلسه انجام نشد."
          : "ورود به جلسه انجام نشد.",
      );
    }
  }, []);

  const openLobbyByCode = useCallback(
    async (roomCode: string, rejoin = false) => {
      try {
        const detail = await talkApi.meetingByCode(roomCode);
        if (
          detail.meeting.status !== "live" &&
          detail.meeting.status !== "scheduled"
        ) {
          await openMeeting(detail.meeting.id);
          return;
        }
        setView({ kind: "lobby", meeting: detail.meeting, rejoin });
      } catch (err) {
        setError(
          err instanceof TalkApiError
            ? err.publicMessage || "پیوستن به جلسه انجام نشد."
            : "پیوستن به جلسه انجام نشد.",
        );
      }
    },
    [openMeeting],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadLists();
        if (!alive) return;
        const joinCode = (params.get("join") || joinRef || "").trim();
        const channelId = params.get("channel");
        const meetingId = params.get("meeting");
        const stored = window.sessionStorage.getItem(ACTIVE_KEY);
        if (joinCode) await openLobbyByCode(joinCode, Boolean(stored));
        else if (stored) await openMeeting(stored);
        else if (channelId) await openChannel(channelId, params.get("message"));
        else if (meetingId) await openMeeting(meetingId);
      } catch {
        if (alive) setError("بارگذاری فضای پایلوت انجام نشد.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [joinRef, loadLists, openChannel, openLobbyByCode, openMeeting, params]);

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

  async function createMeeting() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await talkApi.createMeeting();
      await loadLists();
      setView({ kind: "lobby", meeting: result.meeting });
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

  async function enterRoom(
    meeting: PilotMeetingDetail,
    opts: { micOn: boolean; camOn: boolean },
    rejoin?: boolean,
  ) {
    const joined = await talkApi.joinMeeting({
      meetingId: meeting.id,
      rejoin,
      trigger: rejoin ? "refresh" : "lobby",
      micOn: opts.micOn,
      camOn: opts.camOn,
    });
    const session = new PilotMeetingSession(joined.meeting, user.id, {
      onPhase: (phase) => {
        if (phase === "ended") {
          sessionRef.current = null;
          setActiveMeeting(null);
          window.sessionStorage.removeItem(ACTIVE_KEY);
        }
      },
      onLocalStream: () => undefined,
      onRemoteStream: () => undefined,
      onMeeting: (next) => setActiveMeeting(next),
      onMediaError: (message) => setError(message),
    });
    sessionRef.current = session;
    setActiveMeeting(joined.meeting);
    setMuted(!opts.micOn);
    setCamera(opts.camOn);
    window.sessionStorage.setItem(ACTIVE_KEY, joined.meeting.id);
    await session.begin();
    session.setMuted(!opts.micOn);
    session.setCamera(opts.camOn);
    setView({ kind: "room", meeting: joined.meeting });
    await loadLists();
  }

  async function createChannel(event: FormEvent) {
    event.preventDefault();
    const title = newChannelTitle.trim();
    if (!title || busy) return;
    setBusy(true);
    try {
      const result = await talkApi.createChannel(title);
      setNewChannelTitle("");
      await loadLists();
      await openChannel(result.channel.id);
    } catch {
      setError("ساخت کانال انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function sendChannel(event: FormEvent) {
    event.preventDefault();
    if (view.kind !== "channel") return;
    const body = channelDraft.trim();
    if (!body) return;
    const result = await talkApi.sendChannelMessage(view.channelId, body);
    setMessages((current) => [...current, result.message]);
    setChannelDraft("");
  }

  const liveForChannel = useMemo(() => {
    if (view.kind !== "channel") return null;
    return meetings.find(
      (item) =>
        item.linkedChannelId === view.channelId &&
        (item.status === "live" || item.status === "scheduled"),
    );
  }, [meetings, view]);

  if (view.kind === "lobby") {
    return (
      <MeetingLobby
        user={user}
        meeting={view.meeting}
        onCancel={() => setView({ kind: "home" })}
        onJoin={(opts) => void enterRoom(view.meeting, opts, view.rejoin)}
      />
    );
  }

  if (view.kind === "room" && sessionRef.current) {
    return (
      <PilotMeetingRoom
        user={user}
        meeting={view.meeting}
        session={sessionRef.current}
        muted={muted}
        camera={camera}
        onMute={(next) => {
          setMuted(next);
          sessionRef.current?.setMuted(next);
        }}
        onCamera={(next) => {
          setCamera(next);
          sessionRef.current?.setCamera(next);
        }}
        onDock={() => {
          setView({ kind: "home" });
          void talkApi.track({
            eventName: "pip_docked",
            roomId: view.meeting.id,
            properties: { target_view: "home" },
          });
        }}
        onLeft={() => {
          sessionRef.current = null;
          setActiveMeeting(null);
          setView({ kind: "left", meeting: view.meeting });
        }}
        onEnded={(meetingId) => {
          sessionRef.current = null;
          setActiveMeeting(null);
          window.sessionStorage.removeItem(ACTIVE_KEY);
          void openMeeting(meetingId);
          void loadLists();
        }}
      />
    );
  }

  return (
    <div className="pilot-root asa-workspace">
      <div
        className="pilot-shell"
        style={{ width: "min(1180px, calc(100% - 32px))" }}
      >
        <header className="pilot-topbar">
          <div className="pilot-brand">
            <div className="asa-mark">asa</div>
            <div>
              <strong>Asa · Talk + Meet</strong>
              <span>{user.displayName}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {isAdmin(user) && (
              <a className="pilot-ghost" href="/admin">
                Admin
              </a>
            )}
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
        </div>

        {view.kind === "left" && (
          <div className="asa-rejoin-card">
            <h2>از جلسه خارج شدید</h2>
            <button
              type="button"
              className="asa-join"
              onClick={() =>
                setView({ kind: "lobby", meeting: view.meeting, rejoin: true })
              }
            >
              بازگشت به جلسه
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
            {meetings.map((meeting) => (
              <button
                key={meeting.id}
                type="button"
                className="pilot-nav-btn"
                onClick={() => void openMeeting(meeting.id)}
              >
                {meeting.title}
                {meeting.status === "live" ? " · زنده" : ""}
              </button>
            ))}
            <h2 style={{ marginTop: 18 }}>کانال‌های آساتاک</h2>
            <form
              className="pilot-composer"
              onSubmit={(event) => void createChannel(event)}
            >
              <input
                className="pilot-input"
                value={newChannelTitle}
                onChange={(event) => setNewChannelTitle(event.target.value)}
                placeholder="ساخت کانال جدید"
              />
              <button className="pilot-cta pilot-cta-inline" type="submit">
                ایجاد
              </button>
            </form>
            {channels.map((channel) => {
              const live = meetings.find(
                (item) =>
                  item.linkedChannelId === channel.id && item.status === "live",
              );
              return (
                <button
                  key={channel.id}
                  type="button"
                  className="pilot-nav-btn"
                  onClick={() => void openChannel(channel.id)}
                >
                  {channel.title}
                  {live ? " ●" : ""}
                </button>
              );
            })}
          </aside>

          <section>
            {loading && <p className="pilot-empty">در حال بارگذاری…</p>}
            {error && <p className="pilot-alert pilot-alert-error">{error}</p>}
            {liveForChannel && (
              <div className="asa-live-banner">
                <span className="asa-live-dot" />
                جلسه فعال است • {liveForChannel.participantCount} نفر
                <button
                  type="button"
                  onClick={() => void openMeeting(liveForChannel.id)}
                >
                  بازگشت به جلسه
                </button>
              </div>
            )}
            {view.kind === "home" && !loading && (
              <div className="pilot-home-card">
                <p className="pilot-empty">
                  برای شروع پایلوت دو نفره، جلسه جدید بسازید و لینک ورود را برای
                  نفر دوم بفرستید.
                </p>
              </div>
            )}
            {view.kind === "channel" &&
              messages
                .filter((item) => item.messageType !== "meeting_summary_card")
                .map((item) => (
                  <div key={item.id} className="pilot-msg">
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
                <button className="pilot-cta pilot-cta-inline" type="submit">
                  ارسال
                </button>
              </form>
            )}
            {memory && (
              <MeetingMemoryCard memory={memory} onChange={setMemory} />
            )}
            {!memory && summary && (
              <MeetingSummaryCard
                summary={summary}
                onUpdated={(next) => setSummary(next)}
              />
            )}
          </section>
        </div>
      </div>
      {activeMeeting && sessionRef.current && view.kind !== "room" && (
        <MeetingPip
          title={activeMeeting.title}
          muted={muted}
          onMute={() => {
            const next = !muted;
            setMuted(next);
            sessionRef.current?.setMuted(next);
          }}
          onReturn={() => setView({ kind: "room", meeting: activeMeeting })}
          onLeave={() => {
            void sessionRef.current?.hangup(false);
            sessionRef.current = null;
            setView({ kind: "left", meeting: activeMeeting });
            setActiveMeeting(null);
          }}
        />
      )}
    </div>
  );
}
