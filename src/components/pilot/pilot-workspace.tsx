"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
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
import type { CalendarAdapterEvent } from "@/lib/v4/adapters";
import {
  AsaEntry,
  CharacterMood,
  mapProductEventToCharacter,
} from "@/lib/v4/character-machine";
import { ASA_VERSION } from "@/lib/v4/version";
import { AsaCharacter, AsaDuo } from "@/components/v4/asa-character";
import {
  AsaWordmark,
  IconCalendar,
  IconChannel,
  IconChat,
  IconCheck,
  IconHome,
  IconJoin,
  IconMeet,
  IconPlus,
  IconSearch,
  IconSend,
  IconSettings,
  IconShield,
  IconSummary,
} from "@/components/v4/asa-icons";
import { CalendarView } from "@/components/v4/calendar-view";
import { MeetingLobby } from "./meeting-lobby";
import { MeetingMemoryCard } from "./meeting-memory-card";
import { MeetingPip } from "./meeting-pip";
import { PilotMeetingRoom } from "./pilot-meeting-room";

const ACTIVE_MEETING_KEY = "asa4-active-meeting";

function isSummaryCardMessage(m: PilotChannelMessage): boolean {
  return (
    m.messageType === "meeting_summary_card" ||
    m.messageType === "meeting_summary" ||
    (Boolean(m.summaryId) && m.messageType !== "system")
  );
}

function summaryMeetingId(m: PilotChannelMessage): string | null {
  if (!isSummaryCardMessage(m)) return null;
  const mid = m.metadata?.meetingId ?? m.metadata?.meeting_id ?? m.meetingId;
  return typeof mid === "string" && mid ? mid : null;
}

/** System events (meeting started/ended, channel created) render as small centered lines, not chat bubbles. */
function systemLineText(m: PilotChannelMessage, isFa: boolean): string {
  const body = m.body || "";
  if (isFa) return body;
  const kind = typeof m.metadata?.kind === "string" ? m.metadata.kind : "";
  const name = m.senderName || "Someone";
  if (kind === "meeting_started" || /جلسه را شروع کرد/.test(body))
    return `${name} started the meeting.`;
  if (kind === "meeting_ended" || /جلسه را پایان داد/.test(body))
    return `${name} ended the meeting.`;
  const created = body.match(/کانال «(.+)» را ساخت/);
  if (created) return `${name} created the channel “${created[1]}”.`;
  return body;
}

/** One summary card per meeting: drop repeated summary-card messages for the same meeting. */
function dedupeSummaryCards(list: PilotChannelMessage[]): PilotChannelMessage[] {
  const seen = new Set<string>();
  return list.filter((m) => {
    if (!isSummaryCardMessage(m)) return true;
    const key = summaryMeetingId(m) || m.summaryId || m.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function meetingStatusLabel(status: string, isFa: boolean): string {
  const fa: Record<string, string> = {
    live: "زنده",
    ended: "پایان‌یافته",
    scheduled: "زمان‌بندی‌شده",
    failed: "ناموفق",
  };
  const en: Record<string, string> = {
    live: "Live",
    ended: "Ended",
    scheduled: "Scheduled",
    failed: "Failed",
  };
  return (isFa ? fa : en)[status] ?? status;
}

function channelPreview(
  ch: PilotChannel,
  isFa: boolean,
): string {
  const last = ch.lastMessage;
  if (!last || !last.body) {
    return isFa ? "هنوز پیامی ثبت نشده است" : "No messages yet";
  }
  let body = last.body.replace(/\s+/g, " ").trim();
  if (last.type === "meeting_summary_card") {
    body = (isFa ? "خلاصهٔ جلسه: " : "Meeting summary: ") + body;
  }
  if (body.length > 70) body = body.slice(0, 68).trimEnd() + "…";
  const sender =
    last.senderName && last.type !== "system" && last.type !== "meeting_summary_card"
      ? `${last.senderName}: `
      : "";
  return sender + body;
}

function localizedTitle(
  item: { title: string; titleEn?: string | null },
  isFa: boolean,
): string {
  return !isFa && item.titleEn ? item.titleEn : item.title;
}

type SubView =
  | { kind: "home" }
  | { kind: "channel"; channelId: string; justDeliveredSummary?: boolean }
  | { kind: "calendar" }
  | { kind: "summaries" }
  | { kind: "review"; meetingId: string }
  | { kind: "lobby"; meeting: PilotMeetingDetail; rejoin?: boolean }
  | { kind: "room"; meeting: PilotMeetingDetail; assistantOn: boolean }
  | { kind: "settings" };

interface SavedActiveMeeting {
  id: string;
  roomCode: string;
  title: string;
}

function isAdminUser(user: User) {
  return (
    user.role === "admin" ||
    (user.email ?? "").trim().toLowerCase() === "sinaaghaahmadi@gmail.com"
  );
}

export function PilotWorkspace({
  user,
  onLogout,
  joinRef,
  initialEntry = "talk",
}: {
  user: User;
  onLogout: () => void;
  joinRef?: string;
  initialEntry?: AsaEntry;
}) {
  const { locale, setLocale } = useI18n();
  const isFa = locale === "fa";

  const [entry, setEntry] = useState<AsaEntry>(initialEntry);
  const [view, setView] = useState<SubView>({ kind: "home" });
  const [search, setSearch] = useState("");

  // Core data
  const [channels, setChannels] = useState<PilotChannel[]>([]);
  const [meetings, setMeetings] = useState<PilotMeetingListItem[]>([]);
  const [calEvents, setCalEvents] = useState<CalendarAdapterEvent[]>([]);
  const [messages, setMessages] = useState<PilotChannelMessage[]>([]);
  const [memories, setMemories] = useState<Record<string, PilotMeetingMemory>>({});

  // Review state
  const [reviewSummary, setReviewSummary] = useState<PilotMeetingSummary | null>(null);
  const [reviewMemory, setReviewMemory] = useState<PilotMeetingMemory | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [publishing, setPublishing] = useState(false);

  // Forms
  const [newChannelTitle, setNewChannelTitle] = useState("");
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinOpen, setJoinOpen] = useState(false);
  const [msgDraft, setMsgDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Active WebRTC session & PiP (keeps call alive when browsing Talk!)
  const sessionRef = useRef<PilotMeetingSession | null>(null);
  const originChannelRef = useRef<string | null>(null);
  const [activeMeeting, setActiveMeeting] = useState<PilotMeetingDetail | null>(null);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState(true);
  const [savedRejoin, setSavedRejoin] = useState<SavedActiveMeeting | null>(null);

  // Character state machine
  const [taliMood, setTaliMood] = useState<CharacterMood>("idle");
  const [miloMood, setMiloMood] = useState<CharacterMood>("wave");
  const [online, setOnline] = useState(true);
  const taliTimer = useRef<number | null>(null);

  const triggerTali = useCallback(
    (eventType: "user_typing" | "task_completed" | "error_occurred" | "idle") => {
      if (taliTimer.current) window.clearTimeout(taliTimer.current);
      const snap = mapProductEventToCharacter({ type: eventType }, "talk");
      setTaliMood(snap.mood);
      if (snap.returnAfterMs && snap.returnTo) {
        const next = snap.returnTo.mood;
        taliTimer.current = window.setTimeout(() => setTaliMood(next), snap.returnAfterMs);
      }
    },
    [],
  );

  // Track online/offline for Duo .off state
  useEffect(() => {
    const onOff = () => setOnline(false);
    const onOn = () => setOnline(true);
    window.addEventListener("offline", onOff);
    window.addEventListener("online", onOn);
    return () => {
      window.removeEventListener("offline", onOff);
      window.removeEventListener("online", onOn);
      if (taliTimer.current) window.clearTimeout(taliTimer.current);
    };
  }, []);

  // Load saved rejoin info from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(ACTIVE_MEETING_KEY);
      if (raw) setSavedRejoin(JSON.parse(raw) as SavedActiveMeeting);
    } catch {
      /* ignore */
    }
  }, []);

  // Load channels, meetings, calendar events
  const refreshAll = useCallback(async () => {
    try {
      const [chRes, mtRes, calRes] = await Promise.all([
        talkApi.channels(),
        talkApi.meetings(),
        talkApi.calendarEvents().catch(() => ({ events: [] as CalendarAdapterEvent[] })),
      ]);
      setChannels(chRes.channels);
      setMeetings(mtRes.meetings);
      setCalEvents(calRes.events);
    } catch (e) {
      setErrorMsg(
        e instanceof TalkApiError
          ? e.message
          : isFa
            ? "بارگذاری اطلاعات با خطا روبه‌رو شد."
            : "Could not load workspace data.",
      );
      triggerTali("error_occurred");
      setMiloMood("sorry");
    }
  }, [isFa, triggerTali]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Handle direct /meet/<slug> join link
  const handledJoinRef = useRef<string | null>(null);
  useEffect(() => {
    if (!joinRef || handledJoinRef.current === joinRef) return;
    handledJoinRef.current = joinRef;
    setEntry("meet");
    void (async () => {
      try {
        const res = await talkApi.meetingByCode(joinRef);
        setView({ kind: "lobby", meeting: res.meeting });
      } catch {
        setErrorMsg(
          isFa
            ? "جلسه‌ای با این کد پیدا نشد."
            : "Meeting code not found.",
        );
        setMiloMood("sorry");
      }
    })();
  }, [joinRef, isFa]);

  // Poll channel messages (<2s delivery between 2 users)
  const activeChannelId = view.kind === "channel" ? view.channelId : null;
  const memoriesRef = useRef(memories);
  useEffect(() => {
    memoriesRef.current = memories;
  }, [memories]);

  useEffect(() => {
    if (!activeChannelId) return;
    let alive = true;
    let loading = false;
    const pendingMemories = new Set<string>();
    setMessages((prev) =>
      prev.every((m) => m.channelId === activeChannelId)
        ? prev
        : prev.filter((m) => m.channelId === activeChannelId),
    );
    const load = async () => {
      if (loading) return;
      loading = true;
      try {
        const data = await talkApi.channelMessages(activeChannelId);
        if (!alive) return;
        setMessages(data.messages);
        // Load meeting memories for any summary cards in this thread
        const meetingIds = new Set<string>();
        for (const m of data.messages) {
          const mid = summaryMeetingId(m);
          if (mid) meetingIds.add(mid);
        }
        for (const mid of meetingIds) {
          if (!memoriesRef.current[mid] && !pendingMemories.has(mid)) {
            pendingMemories.add(mid);
            void talkApi
              .meetingMemory(mid)
              .then((mem) => {
                memoriesRef.current = { ...memoriesRef.current, [mid]: mem };
                setMemories((prev) => ({ ...prev, [mid]: mem }));
              })
              .catch(() => undefined)
              .finally(() => {
                pendingMemories.delete(mid);
              });
          }
        }
      } catch {
        /* keep polling */
      } finally {
        loading = false;
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 1200);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [activeChannelId]);

  // Switch between /talk and /meet entries
  function switchEntry(next: AsaEntry) {
    setEntry(next);
    setErrorMsg("");
    setTaliMood("idle");
    setMiloMood("wave");
    setView({ kind: "home" });
    if (typeof window !== "undefined") {
      const target = next === "meet" ? "/meet" : "/talk";
      if (window.location.pathname !== target) {
        window.history.replaceState(null, "", target);
      }
    }
  }

  // Create channel
  async function handleCreateChannel(e: FormEvent) {
    e.preventDefault();
    const title = newChannelTitle.trim();
    if (!title) return;
    setBusy(true);
    try {
      const res = await talkApi.createChannel(title);
      setChannels((prev) => [res.channel, ...prev]);
      setNewChannelTitle("");
      setNewChannelOpen(false);
      setView({ kind: "channel", channelId: res.channel.id });
    } catch (err) {
      setErrorMsg(
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "ساخت گفتگو انجام نشد."
            : "Failed to create conversation.",
      );
      triggerTali("error_occurred");
    } finally {
      setBusy(false);
    }
  }

  // Send message in channel
  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (view.kind !== "channel") return;
    const body = msgDraft.trim();
    if (!body) return;
    setMsgDraft("");
    triggerTali("idle");
    try {
      const res = await talkApi.sendChannelMessage(view.channelId, body);
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message],
      );
      void talkApi
        .track({
          eventName: "dm_or_channel_message_sent",
          channelId: view.channelId,
        })
        .catch(() => undefined);
    } catch (err) {
      setErrorMsg(
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "ارسال پیام انجام نشد."
            : "Message failed to send.",
      );
      triggerTali("error_occurred");
    }
  }

  // Start a new meeting (from Meet home, Calendar, or inside a Talk channel)
  async function startMeeting(title: string, linkedChannelId?: string | null) {
    if (linkedChannelId) originChannelRef.current = linkedChannelId;
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await talkApi.createMeeting(
        title.trim() || (isFa ? "جلسهٔ فوری آسا" : "Quick Asa Meeting"),
        linkedChannelId || undefined,
      );
      await refreshAll();
      void talkApi
        .track({
          eventName: "meeting_started",
          roomId: res.meeting.id,
          channelId: linkedChannelId || undefined,
        })
        .catch(() => undefined);
      // If started from inside a conversation, drop an invite message with the link!
      if (linkedChannelId) {
        const inviteLink =
          typeof window !== "undefined"
            ? `${window.location.origin}${res.meeting.joinPath}`
            : res.meeting.joinPath;
        void talkApi
          .sendChannelMessage(
            linkedChannelId,
            isFa
              ? `🎥 جلسهٔ «${res.meeting.title}» شروع شد — لینک ورود: ${inviteLink}`
              : `🎥 Meeting "${res.meeting.title}" started — join link: ${inviteLink}`,
          )
          .catch(() => undefined);
      }
      setView({ kind: "lobby", meeting: res.meeting });
    } catch (err) {
      setErrorMsg(
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "شروع جلسه انجام نشد."
            : "Could not start meeting.",
      );
      setMiloMood("sorry");
      triggerTali("error_occurred");
    } finally {
      setBusy(false);
    }
  }

  // Join meeting by code or URL
  async function handleJoinByCode(e: FormEvent) {
    e.preventDefault();
    const raw = joinCode.trim();
    if (!raw) return;
    const extracted = raw.includes("/meet/") ? raw.split("/meet/").pop() || raw : raw;
    setBusy(true);
    setErrorMsg("");
    try {
      const res = await talkApi.meetingByCode(extracted);
      setJoinCode("");
      setJoinOpen(false);
      setView({ kind: "lobby", meeting: res.meeting });
    } catch {
      setErrorMsg(
        isFa ? "کد جلسه معتبر نیست." : "Invalid meeting code.",
      );
      setMiloMood("sorry");
    } finally {
      setBusy(false);
    }
  }

  // Enter the live meeting room from lobby
  async function enterRoom(
    meeting: PilotMeetingDetail,
    opts: { micOn: boolean; camOn: boolean; inviteAssistant?: boolean },
    isRejoin = false,
  ) {
    setBusy(true);
    setErrorMsg("");
    try {
      if (isRejoin) {
        void talkApi
          .track({ eventName: "participant_rejoin_attempted", roomId: meeting.id })
          .catch(() => undefined);
      } else {
        void talkApi
          .track({ eventName: "join_attempt_started", roomId: meeting.id })
          .catch(() => undefined);
      }
      const joined = await talkApi.joinMeeting({
        meetingId: meeting.id,
        rejoin: isRejoin,
        micOn: opts.micOn,
        camOn: opts.camOn,
      });
      sessionRef.current?.dispose();
      const session = new PilotMeetingSession(joined.meeting, user.id, {
        onPhase: () => undefined,
        onLocalStream: () => undefined,
        onRemoteStream: () => undefined,
        onMeeting: (m) => setActiveMeeting(m),
        onMediaError: () => undefined,
      });
      await session.begin().catch(() => undefined);
      session.setMuted(!opts.micOn);
      session.setCamera(opts.camOn);
      sessionRef.current = session;
      setActiveMeeting(joined.meeting);
      setMuted(!opts.micOn);
      setCamera(opts.camOn);
      const saved: SavedActiveMeeting = {
        id: joined.meeting.id,
        roomCode: joined.meeting.roomCode,
        title: joined.meeting.title,
      };
      setSavedRejoin(saved);
      try {
        localStorage.setItem(ACTIVE_MEETING_KEY, JSON.stringify(saved));
      } catch {
        /* ignore */
      }
      void talkApi
        .track({
          eventName: isRejoin ? "participant_rejoined_success" : "participant_joined",
          roomId: joined.meeting.id,
        })
        .catch(() => undefined);
      setView({
        kind: "room",
        meeting: joined.meeting,
        assistantOn: opts.inviteAssistant ?? true,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "ورود به جلسه ممکن نشد."
            : "Could not join meeting.",
      );
      setMiloMood("sorry");
    } finally {
      setBusy(false);
    }
  }

  // Rejoin saved meeting with 1 click (Acceptance #6)
  async function handleOneClickRejoin(saved: SavedActiveMeeting) {
    setBusy(true);
    try {
      const res = await talkApi.meetingByCode(saved.roomCode);
      await enterRoom(res.meeting, { micOn: true, camOn: false, inviteAssistant: true }, true);
    } catch {
      setErrorMsg(
        isFa ? "جلسه قبلاً پایان یافته است." : "This meeting has already ended.",
      );
      setSavedRejoin(null);
      try {
        localStorage.removeItem(ACTIVE_MEETING_KEY);
      } catch {
        /* ignore */
      }
    } finally {
      setBusy(false);
    }
  }

  // Dock to AsaTalk while keeping call active (Acceptance #7)
  function dockToTalk() {
    if (activeMeeting) {
      void talkApi
        .track({ eventName: "pip_docked", roomId: activeMeeting.id })
        .catch(() => undefined);
    }
    setEntry("talk");
    if (channels[0]) {
      setView({ kind: "channel", channelId: channels[0].id });
    } else {
      setView({ kind: "home" });
    }
  }

  // Leave meeting (keeps savedRejoin so user can rejoin with 1 click)
  async function leaveActiveMeeting() {
    const mid = activeMeeting?.id;
    sessionRef.current?.dispose();
    sessionRef.current = null;
    setActiveMeeting(null);
    if (mid) {
      await talkApi.leaveMeeting(mid).catch(() => undefined);
    }
    setView({ kind: "home" });
    void refreshAll();
  }

  // Open Host Review screen for a finished meeting (Acceptance #9)
  async function openHostReview(meetingId: string) {
    sessionRef.current?.dispose();
    sessionRef.current = null;
    setActiveMeeting(null);
    setSavedRejoin(null);
    try {
      localStorage.removeItem(ACTIVE_MEETING_KEY);
    } catch {
      /* ignore */
    }
    setView({ kind: "review", meetingId });
    setReviewSummary(null);
    setReviewMemory(null);
    try {
      const [sum, mem] = await Promise.all([
        talkApi.meetingSummary(meetingId),
        talkApi.meetingMemory(meetingId).catch(() => null),
      ]);
      setReviewSummary(sum);
      setReviewMemory(mem);
      setReviewNote(sum.executiveSummary || mem?.summaryFa || "");
      void talkApi
        .track({ eventName: "ai_summary_generated", roomId: meetingId })
        .catch(() => undefined);
    } catch {
      setErrorMsg(
        isFa ? "ساخت خلاصهٔ جلسه انجام نشد." : "Could not generate meeting summary.",
      );
      setMiloMood("sorry");
    }
  }

  // Approve & publish summary to AsaTalk thread (Acceptance #9 & #10)
  async function handlePublishSummary() {
    if (view.kind !== "review") return;
    setPublishing(true);
    try {
      const targetChannel =
        reviewSummary?.transfer?.channelId ||
        reviewSummary?.meeting?.linkedChannelId ||
        originChannelRef.current ||
        channels[0]?.id ||
        undefined;
      let destChannel = targetChannel;
      if (!reviewSummary?.transfer?.transferred) {
        try {
          const updated = await talkApi.transferSummary(view.meetingId, targetChannel);
          setReviewSummary(updated);
          destChannel = updated.transfer.channelId || targetChannel;
        } catch (err) {
          // If already transferred (409), proceed smoothly to the transferred channel
          if (!(err instanceof TalkApiError && err.status === 409)) throw err;
        }
      }
      void talkApi
        .track({
          eventName: "decisions_pushed_to_asatalk",
          roomId: view.meetingId,
          channelId: destChannel,
        })
        .catch(() => undefined);
      await refreshAll();
      setEntry("talk");
      if (destChannel) {
        setView({ kind: "channel", channelId: destChannel, justDeliveredSummary: true });
      } else {
        setView({ kind: "home" });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof TalkApiError
          ? err.message
          : isFa
            ? "انتشار خلاصه در آساتاک انجام نشد."
            : "Could not publish summary to AsaTalk.",
      );
    } finally {
      setPublishing(false);
    }
  }

  const filteredChannels = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter((c) => c.title.toLowerCase().includes(q));
  }, [channels, search]);

  // Fullscreen lobby or room views
  if (view.kind === "lobby") {
    return (
      <MeetingLobby
        user={user}
        meeting={view.meeting}
        onJoin={(opts) => void enterRoom(view.meeting, opts, Boolean(view.rejoin))}
        onCancel={() => setView({ kind: "home" })}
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
        initialAssistant={view.assistantOn}
        onMute={(next) => {
          setMuted(next);
          sessionRef.current?.setMuted(next);
        }}
        onCamera={(next) => {
          setCamera(next);
          sessionRef.current?.setCamera(next);
        }}
        onDock={dockToTalk}
        onLeft={() => void leaveActiveMeeting()}
        onEnded={(mid) => void openHostReview(mid)}
      />
    );
  }

  const currentChannel =
    view.kind === "channel" ? channels.find((c) => c.id === view.channelId) : null;

  return (
    <div className="asa4-shell" dir={isFa ? "rtl" : "ltr"} data-entry={entry}>
      {/* Top Bar */}
      <header className="asa4-topbar">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setView({ kind: "home" })}
            className="asa4-brand-link"
          >
            <AsaWordmark entry={entry} />
          </button>

          {/* Entry Switcher: AsaTalk <-> AsaMeet (Acceptance #2) */}
          <div className="asa4-entry-switch" role="tablist" aria-label="Product switcher">
            <button
              type="button"
              role="tab"
              aria-selected={entry === "talk"}
              data-active={entry === "talk"}
              onClick={() => switchEntry("talk")}
              className="asa4-entry-tab"
              data-testid="switch-to-talk"
            >
              <span className="asa4-entry-dot" style={{ background: "#F0644A" }} />
              <span>{isFa ? "آساتاک" : "AsaTalk"}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={entry === "meet"}
              data-active={entry === "meet"}
              onClick={() => switchEntry("meet")}
              className="asa4-entry-tab"
              data-testid="switch-to-meet"
            >
              <span className="asa4-entry-dot" style={{ background: "#24697A" }} />
              <span>{isFa ? "آسامیت" : "AsaMeet"}</span>
            </button>
          </div>
        </div>

        <label className="asa4-search">
          <IconSearch size={15} className="text-[#6E7A7B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isFa ? "جستجوی پیام، جلسه و افراد" : "Search messages, meetings, people"
            }
          />
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocale(isFa ? "en" : "fa")}
            className="asa4-btn asa4-btn-ghost !px-3 !py-1.5 !text-xs"
            data-testid="topbar-lang-toggle"
          >
            {isFa ? "EN" : "فا"}
          </button>
          {isAdminUser(user) && (
            <Link
              href="/admin"
              className="asa4-btn asa4-btn-ghost hidden !px-3 !py-1.5 !text-xs sm:inline-flex"
            >
              <IconShield size={14} />
              <span>{isFa ? "ادمین" : "Admin"}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setView({ kind: "settings" })}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#DDEDEE] text-sm font-bold text-[#123F4B]"
            title={user.displayName}
            data-testid="topbar-avatar-btn"
          >
            {user.displayName.slice(0, 1)}
          </button>
        </div>
      </header>

      {/* Desktop Sidebar */}
      <aside className="asa4-sidebar">
        <nav className="space-y-1">
          {entry === "talk" ? (
            <>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={view.kind === "home" || view.kind === "channel"}
                onClick={() => setView({ kind: "home" })}
                data-testid="nav-talk-home"
              >
                <span className="flex items-center gap-2.5">
                  <IconChat size={18} />
                  <span>{isFa ? "گفتگوها" : "Chats"}</span>
                </span>
                {channels.length > 0 && (
                  <span className="asa4-badge" style={{ background: "#F0644A" }}>
                    {channels.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={false}
                onClick={() => switchEntry("meet")}
              >
                <span className="flex items-center gap-2.5">
                  <IconMeet size={18} />
                  <span>{isFa ? "جلسه‌ها" : "Meetings"}</span>
                </span>
              </button>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={view.kind === "calendar"}
                onClick={() => setView({ kind: "calendar" })}
                data-testid="nav-calendar"
              >
                <span className="flex items-center gap-2.5">
                  <IconCalendar size={18} />
                  <span>{isFa ? "تقویم" : "Calendar"}</span>
                </span>
              </button>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={view.kind === "summaries" || view.kind === "review"}
                onClick={() => setView({ kind: "summaries" })}
                data-testid="nav-summaries"
              >
                <span className="flex items-center gap-2.5">
                  <IconSummary size={18} />
                  <span>{isFa ? "خلاصه‌ها" : "Summaries"}</span>
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={view.kind === "home"}
                onClick={() => setView({ kind: "home" })}
                data-testid="nav-meet-home"
              >
                <span className="flex items-center gap-2.5">
                  <IconHome size={18} />
                  <span>{isFa ? "خانه" : "Home"}</span>
                </span>
              </button>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={view.kind === "calendar"}
                onClick={() => setView({ kind: "calendar" })}
                data-testid="nav-calendar"
              >
                <span className="flex items-center gap-2.5">
                  <IconCalendar size={18} />
                  <span>{isFa ? "تقویم" : "Calendar"}</span>
                </span>
              </button>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={view.kind === "summaries" || view.kind === "review"}
                onClick={() => setView({ kind: "summaries" })}
                data-testid="nav-summaries"
              >
                <span className="flex items-center gap-2.5">
                  <IconSummary size={18} />
                  <span>{isFa ? "خلاصه‌ها" : "Summaries"}</span>
                </span>
              </button>
              <button
                type="button"
                className="asa4-nav-item"
                data-active={false}
                onClick={() => switchEntry("talk")}
              >
                <span className="flex items-center gap-2.5">
                  <IconChat size={18} />
                  <span>{isFa ? "گفتگوها" : "Chats"}</span>
                </span>
                {channels.length > 0 && (
                  <span className="asa4-badge" style={{ background: "#24697A" }}>
                    {channels.length}
                  </span>
                )}
              </button>
            </>
          )}
        </nav>

        <div className="space-y-2 border-t border-[#EADFD2] pt-3">
          <button
            type="button"
            className="asa4-nav-item"
            data-active={view.kind === "settings"}
            onClick={() => setView({ kind: "settings" })}
            data-testid="nav-settings"
          >
            <span className="flex items-center gap-2.5">
              <IconSettings size={18} />
              <span>{isFa ? "تنظیمات" : "Settings"}</span>
            </span>
          </button>
          <div
            className="asa4-mono px-3 text-[11px] text-[#6E7A7B]"
            data-testid="asa-version-label"
          >
            Asa {ASA_VERSION}
          </div>
        </div>
      </aside>

      {/* Main Content Surface */}
      <main className="asa4-main">
        {/* 1-Click Rejoin Banner (Acceptance #6) */}
        {savedRejoin && !activeMeeting && (
          <div
            className="asa4-card-enter mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#24697A]/25 bg-[#DDEDEE] px-4 py-3 text-sm text-[#123F4B]"
            data-testid="rejoin-banner"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#2FA36B]" />
              <span>
                {isFa
                  ? `جلسهٔ «${savedRejoin.title}» هنوز باز است.`
                  : `Meeting "${savedRejoin.title}" is still open.`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleOneClickRejoin(savedRejoin)}
                className="asa4-btn asa4-btn-teal !px-3.5 !py-1.5 !text-xs"
                data-testid="one-click-rejoin-btn"
              >
                {isFa ? "بازگشت به جلسه" : "Rejoin meeting"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavedRejoin(null);
                  try {
                    localStorage.removeItem(ACTIVE_MEETING_KEY);
                  } catch {
                    /* ignore */
                  }
                }}
                className="text-xs text-[#6E7A7B] hover:text-[#17282C]"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Offline / Error Banner with Character Retry (Acceptance #10) */}
        {!online && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border border-[#D9433B]/30 bg-[#FDE6DE] p-4">
            <div className="flex items-center gap-4">
              <AsaDuo size={130} moodA="sorry" moodB="sorry" offline />
              <div className="text-sm font-semibold text-[#C9442F]">
                {isFa ? "اتصال اینترنت قطع شده است." : "Connection lost."}
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9433B]/30 bg-[#FDE6DE] px-4 py-3 text-sm text-[#C9442F]"
            role="alert"
            data-testid="workspace-error"
          >
            <div className="flex items-center gap-3">
              <AsaCharacter who={entry === "meet" ? "mimo" : "tali"} mood="sorry" size={46} />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                setTaliMood("idle");
                setMiloMood("wave");
                void refreshAll();
              }}
              className="asa4-btn asa4-btn-coral !px-3.5 !py-1.5 !text-xs"
              data-testid="error-retry-btn"
            >
              {isFa ? "تلاش دوباره" : "Retry"}
            </button>
          </div>
        )}

        {/* ===================== ASATALK HOME (matches 02-talk-home.png) ===================== */}
        {entry === "talk" && view.kind === "home" && (
          <div className="asa4-page-enter grid grid-cols-1 gap-6 lg:grid-cols-[1fr_250px]" data-testid="talk-home">
            <section className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <h1 className="asa4-display text-2xl text-[#17282C]">
                  {isFa ? "گفتگوها" : "Conversations"}
                </h1>
                <button
                  type="button"
                  onClick={() => setNewChannelOpen((v) => !v)}
                  className="asa4-btn asa4-btn-coral"
                  data-testid="new-channel-btn"
                >
                  <IconPlus size={15} />
                  <span>{isFa ? "گفتگوی جدید" : "New chat"}</span>
                </button>
              </div>

              {newChannelOpen && (
                <form
                  onSubmit={(e) => void handleCreateChannel(e)}
                  className="asa4-card-enter flex items-center gap-2 rounded-2xl border border-[#F0644A]/25 bg-[#FDE6DE]/40 p-3"
                >
                  <input
                    value={newChannelTitle}
                    onChange={(e) => {
                      setNewChannelTitle(e.target.value);
                      triggerTali("user_typing");
                    }}
                    placeholder={isFa ? "نام گفتگو یا کانال (مثلاً تیم محصول)" : "Channel name"}
                    className="asa4-input"
                    data-testid="new-channel-input"
                    required
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="asa4-btn asa4-btn-coral shrink-0"
                    data-testid="create-channel-submit"
                  >
                    {isFa ? "ساخت" : "Create"}
                  </button>
                </form>
              )}

              <div className="divide-y divide-[#EADFD2]/60">
                {filteredChannels.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#6E7A7B]">
                    {isFa
                      ? "هنوز گفتگویی ساخته نشده است. اولین گفتگو را بسازید."
                      : "No conversations yet. Create your first one."}
                  </p>
                ) : (
                  filteredChannels.map((ch, idx) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setView({ kind: "channel", channelId: ch.id })}
                      className="asa4-row"
                      data-highlight={idx === 0}
                      data-testid={`channel-row-${idx}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FDE6DE] text-[#C9442F]">
                          <IconChannel size={17} />
                        </span>
                        <div>
                          <div className="font-bold text-[#17282C]"><bdi>{localizedTitle(ch, isFa)}</bdi></div>
                          <div className="text-xs text-[#6E7A7B]">
                            <span data-testid="channel-row-preview">{channelPreview(ch, isFa)}</span>
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#F0644A]">
                        {isFa ? "ورود ←" : "Open →"}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </section>

            {/* One primary character moment on Talk Home: Tali Greeting Card */}
            <aside className="asa4-talk-hero-card asa4-card-enter h-fit">
              <AsaCharacter who="tali" mood={taliMood} size={104} />
              <h2 className="asa4-display text-lg text-[#17282C]">
                {isFa ? "سلام " : "Hi "}<bdi>{user.displayName}</bdi>
              </h2>
              <p className="text-xs leading-relaxed text-[#6E7A7B]">
                {isFa
                  ? `امروز ${channels.length} گفتگوی فعال و ${meetings.length} جلسه در فضای کاری شماست.`
                  : `You have ${channels.length} active chats and ${meetings.length} meetings.`}
              </p>
              <button
                type="button"
                onClick={() => switchEntry("meet")}
                className="asa4-btn asa4-btn-ghost mt-1 !px-4 !py-2 !text-xs"
              >
                <IconMeet size={14} />
                <span>{isFa ? "رفتن به آسامیت" : "Go to AsaMeet"}</span>
              </button>
            </aside>
          </div>
        )}

        {/* ===================== ASATALK CHANNEL THREAD (matches 03-chat.png & 13-summary.png) ===================== */}
        {view.kind === "channel" && (
          <div className="asa4-page-enter flex min-h-[70vh] flex-1 flex-col" data-testid="channel-view">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADFD2] pb-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FDE6DE] text-[#C9442F]">
                  <IconChannel size={18} />
                </span>
                <div>
                  <h1 className="asa4-display text-lg text-[#17282C]">
                    {currentChannel ? <bdi>{localizedTitle(currentChannel, isFa)}</bdi> : isFa ? "گفتگو" : "Conversation"}
                  </h1>
                  <p className="text-xs text-[#6E7A7B]">
                    {isFa ? "پیام‌ها و خلاصهٔ جلسه‌ها اینجا ثبت می‌شوند" : "Messages and meeting summaries live here"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setView({ kind: "calendar" })}
                  className="asa4-btn asa4-btn-ghost !px-3.5 !py-2 !text-xs"
                >
                  <IconCalendar size={14} />
                  <span>{isFa ? "زمان‌بندی جلسه" : "Schedule"}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void startMeeting(
                      currentChannel?.title || (isFa ? "جلسهٔ گفتگو" : "Thread meeting"),
                      view.channelId,
                    )
                  }
                  className="asa4-btn asa4-btn-teal !px-4 !py-2 !text-xs"
                  data-testid="start-meeting-from-chat-btn"
                >
                  <IconMeet size={14} />
                  <span>{isFa ? "شروع جلسه" : "Start meeting"}</span>
                </button>
              </div>
            </header>

            {/* Summary Delivery Celebration Moment (Duo celebrate+happy) */}
            {view.justDeliveredSummary && (
              <div
                className="asa4-card-enter mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#24697A]/20 bg-gradient-to-l from-[#DDEDEE]/70 to-[#FDE6DE]/60 px-4 py-3"
                data-testid="summary-delivery-celebration"
              >
                <div className="flex items-center gap-3">
                  <AsaDuo size={150} moodA="celebrate" moodB="happy" />
                  <div>
                    <div className="text-sm font-bold text-[#17282C]">
                      {isFa
                        ? "خلاصهٔ جلسه به آساتاک رسید!"
                        : "Meeting summary delivered to AsaTalk!"}
                    </div>
                    <p className="text-xs text-[#6E7A7B]">
                      {isFa
                        ? "میلو خلاصه را فرستاد و تالی آن را در گفتگو منتشر کرد."
                        : "Milo prepared the summary and Tali posted it in the conversation."}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Messages list */}
            <div className="my-4 flex-1 space-y-3 overflow-y-auto pe-1" data-testid="channel-messages">
              {messages.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#6E7A7B]">
                  {isFa
                    ? "گفتگو را با اولین پیام یا شروع یک جلسه آغاز کنید."
                    : "Start the conversation with a message or launch a meeting."}
                </div>
              ) : (
                dedupeSummaryCards(messages).map((m) => {
                  const mid = summaryMeetingId(m);
                  const mem = mid ? memories[mid] : null;
                  const isMine = m.senderId === user.id;
                  if (m.messageType === "system") {
                    return (
                      <div
                        key={m.id}
                        className="asa4-msg-enter flex justify-center py-0.5"
                        data-testid="channel-message-item"
                        data-system-line="true"
                      >
                        <span
                          className="asa4-system-line inline-flex max-w-[90%] items-center gap-1.5 rounded-full border border-[#EADFD2] bg-[#FBF6EF] px-3 py-1 text-center text-[11px] leading-relaxed text-[#6E7A7B]"
                          role="note"
                        >
                          <bdi>{systemLineText(m, isFa)}</bdi>
                          <span aria-hidden="true" className="opacity-60">·</span>
                          <span className="asa4-mono text-[10px] opacity-70">
                            {new Date(m.createdAt).toLocaleTimeString(isFa ? "fa-IR" : "en-US", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={m.id}
                      className="asa4-msg-enter flex flex-col gap-1"
                      data-testid="channel-message-item"
                    >
                      <div className="flex items-center gap-2 text-xs text-[#6E7A7B]">
                        <span className="font-bold text-[#17282C]">
                          {m.senderName || (isFa ? "دستیار آسا" : "Asa Assistant")}
                        </span>
                        <span className="asa4-mono text-[11px]">
                          {new Date(m.createdAt).toLocaleTimeString(isFa ? "fa-IR" : "en-US", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {mem ? (
                        <MeetingMemoryCard
                          memory={mem}
                          onUpdated={(next) =>
                            setMemories((prev) => ({ ...prev, [next.meetingId]: next }))
                          }
                          onTaskChecked={() => triggerTali("task_completed")}
                        />
                      ) : (
                        <div
                          className={`max-w-xl rounded-[18px] px-4 py-2.5 text-sm leading-relaxed ${
                            isMine
                              ? "bg-[#FDE6DE] text-[#17282C]"
                              : "bg-[#F7EFE6] text-[#17282C]"
                          }`}
                        >
                          {m.body}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Composer + Single primary character moment on thread: Tali typing/happy/idle */}
            <div className="mt-auto border-t border-[#EADFD2] pt-3">
              {(
                <div
                  className="mb-2 flex items-center gap-2 text-xs text-[#6E7A7B]"
                  data-testid="thread-tali-status"
                  data-tali-mood={taliMood}
                >
                  <AsaCharacter who="tali" mood={taliMood} size={44} />
                  <span>
                    {taliMood === "typing"
                      ? isFa
                        ? "در حال نوشتن پیام..."
                        : "Composing message..."
                      : taliMood === "happy"
                        ? isFa
                          ? "عالی! کار تیک خورد 🎉"
                          : "Nice! Task completed 🎉"
                        : isFa
                          ? "تالی آمادهٔ ارسال است"
                          : "Tali is ready"}
                  </span>
                </div>
              )}
              <form
                onSubmit={(e) => void handleSendMessage(e)}
                className="flex items-center gap-2 rounded-[18px] border border-[#EADFD2] bg-white px-3 py-2 shadow-xs"
              >
                <input
                  value={msgDraft}
                  onChange={(e) => {
                    setMsgDraft(e.target.value);
                    if (e.target.value.trim()) triggerTali("user_typing");
                  }}
                  placeholder={isFa ? "پیام بنویسید..." : "Write a message..."}
                  className="w-full bg-transparent px-2 py-1.5 text-sm text-[#17282C] outline-none"
                  data-testid="channel-composer-input"
                />
                <button
                  type="submit"
                  className="asa4-btn asa4-btn-coral !h-10 !w-10 !p-0"
                  aria-label={isFa ? "ارسال" : "Send"}
                  data-testid="channel-composer-send"
                >
                  <IconSend size={16} />
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ===================== ASAMEET HOME (matches 04-meet-home.png) ===================== */}
        {entry === "meet" && view.kind === "home" && (
          <div className="asa4-page-enter flex flex-col gap-6" data-testid="meet-home">
            {/* Dark Teal Hero Banner with Milo (one primary character moment) */}
            <section className="asa4-meet-banner asa4-card-enter">
              <div>
                <p className="text-xs text-[#DDEDEE]/80">
                  {new Date().toLocaleDateString(isFa ? "fa-IR" : "en-US", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </p>
                <h1 className="asa4-display mt-1 text-2xl text-[#FFFBF6] md:text-3xl">
                  {isFa
                    ? <>
                        همه‌چیز آماده است، <bdi>{user.displayName}</bdi>.
                      </>
                    : <>
                        Everything is ready, <bdi>{user.displayName}</bdi>.
                      </>}
                </h1>
                <p className="mt-1 text-xs text-[#DDEDEE]/75">
                  {isFa
                    ? "جلسه از دل گفتگو شروع می‌شود و خلاصه‌اش به همان گفتگو برمی‌گردد."
                    : "Meetings start from conversations and their summaries come right back."}
                </p>
              </div>
              <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-full bg-[#FFFBF6]/95 p-2 shadow-lg">
                <AsaCharacter who="mimo" mood={miloMood} size={96} />
              </div>
            </section>

            {/* 3 Primary Action Cards */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void startMeeting(isFa ? "جلسهٔ فوری تیم" : "Instant Team Meeting")}
                className="asa4-meet-action-card"
                data-primary="true"
                data-testid="meet-new-btn"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#24697A] text-white">
                  <IconMeet size={19} />
                </span>
                <div>
                  <div className="font-bold text-[#17282C]">
                    {isFa ? "جلسهٔ جدید" : "New meeting"}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7A7B]">
                    {isFa ? "شروع فوری یا ساخت لینک دعوت" : "Start now or create an invite link"}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setJoinOpen((v) => !v)}
                className="asa4-meet-action-card"
                data-testid="meet-join-toggle"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFFBF6] text-[#17282C] shadow-xs">
                  <IconJoin size={19} />
                </span>
                <div>
                  <div className="font-bold text-[#17282C]">
                    {isFa ? "پیوستن" : "Join"}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7A7B]">
                    {isFa ? "با لینک یا کد جلسه" : "With a link or meeting code"}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setView({ kind: "calendar" })}
                className="asa4-meet-action-card"
                data-testid="meet-schedule-btn"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFFBF6] text-[#17282C] shadow-xs">
                  <IconCalendar size={19} />
                </span>
                <div>
                  <div className="font-bold text-[#17282C]">
                    {isFa ? "زمان‌بندی" : "Schedule"}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7A7B]">
                    {isFa ? "ثبت در تقویم داخلی آسا" : "Add to Asa Calendar"}
                  </div>
                </div>
              </button>
            </section>

            {joinOpen && (
              <form
                onSubmit={(e) => void handleJoinByCode(e)}
                className="asa4-card-enter flex items-center gap-2 rounded-2xl border border-[#24697A]/25 bg-[#DDEDEE]/50 p-3"
              >
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder={isFa ? "کد یا لینک جلسه را وارد کنید..." : "Enter meeting code or URL..."}
                  dir="ltr"
                  className="asa4-input"
                  data-testid="meet-join-code-input"
                  required
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="asa4-btn asa4-btn-teal shrink-0"
                  data-testid="meet-join-submit"
                >
                  {isFa ? "ورود" : "Join"}
                </button>
              </form>
            )}

            {/* Today's / Recent Meetings */}
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="asa4-display text-lg text-[#17282C]">
                  {isFa ? "جلسه‌های اخیر و امروز" : "Today's & recent meetings"}
                </h2>
                <button
                  type="button"
                  onClick={() => setView({ kind: "calendar" })}
                  className="text-xs font-semibold text-[#24697A] hover:underline"
                >
                  {isFa ? "مشاهدهٔ تقویم" : "Open calendar"}
                </button>
              </div>
              <div className="space-y-2">
                {meetings.length === 0 ? (
                  <p className="rounded-2xl border border-[#EADFD2] bg-[#FAF5EE] p-6 text-center text-sm text-[#6E7A7B]">
                    {isFa ? "هنوز جلسه‌ای ثبت نشده است." : "No meetings yet."}
                  </p>
                ) : (
                  meetings.slice(0, 8).map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EADFD2] bg-[#FAF5EE] px-4 py-3"
                    >
                      <div>
                        <div className="font-bold text-[#17282C]"><bdi>{localizedTitle(m, isFa)}</bdi></div>
                        <div className="asa4-mono mt-0.5 text-xs text-[#6E7A7B]">
                          <bdi>{m.roomCode}</bdi> ·{" "}
                          <span
                            className="asa4-status-pill"
                            data-status={m.status}
                            data-testid="meeting-status-label"
                          >
                            {meetingStatusLabel(m.status, isFa)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openHostReview(m.id)}
                          className="asa4-btn asa4-btn-ghost !px-3 !py-1.5 !text-xs"
                        >
                          {isFa ? "خلاصه" : "Summary"}
                        </button>
                        {m.status !== "ended" && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleOneClickRejoin({
                                id: m.id,
                                roomCode: m.roomCode,
                                title: m.title,
                              })
                            }
                            className="asa4-btn asa4-btn-teal !px-3.5 !py-1.5 !text-xs"
                          >
                            {isFa ? "ورود" : "Join"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        )}

        {/* ===================== CALENDAR VIEW (matches 14-calendar.png) ===================== */}
        {view.kind === "calendar" && (
          <CalendarView
            events={calEvents}
            channels={channels}
            onCreated={(ev) => setCalEvents((prev) => [...prev, ev])}
            onStartMeeting={(title, chId) => void startMeeting(title, chId)}
          />
        )}

        {/* ===================== SUMMARIES LIST ===================== */}
        {view.kind === "summaries" && (
          <div className="asa4-page-enter space-y-4">
            <h1 className="asa4-display text-2xl text-[#17282C]">
              {isFa ? "خلاصهٔ جلسه‌ها" : "Meeting summaries"}
            </h1>
            <div className="space-y-2.5">
              {meetings.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-2xl border border-[#EADFD2] bg-[#FAF5EE] px-4 py-3"
                >
                  <div>
                    <div className="font-bold text-[#17282C]"><bdi>{localizedTitle(m, isFa)}</bdi></div>
                    <div className="asa4-mono text-xs text-[#6E7A7B]">{m.roomCode}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void openHostReview(m.id)}
                    className="asa4-btn asa4-btn-teal !px-3.5 !py-1.5 !text-xs"
                  >
                    {isFa ? "مرور و انتشار" : "Review & publish"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== HOST SUMMARY REVIEW (matches 12-review.png) ===================== */}
        {view.kind === "review" && (
          <div className="asa4-page-enter mx-auto w-full max-w-2xl space-y-5" data-testid="host-review-view">
            <header className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#24697A]">
                  {isFa ? "پیش‌نویس دستیار · پیش از انتشار" : "Assistant draft · Host review"}
                </p>
                <h1 className="asa4-display text-2xl text-[#17282C]">
                  {isFa ? "خلاصه آمادهٔ مرور است" : "Summary ready for review"}
                </h1>
              </div>
              <AsaDuo size={156} moodA="celebrate" moodB="happy" />
            </header>

            {!reviewSummary ? (
              <div className="rounded-2xl border border-[#EADFD2] bg-[#FAF5EE] p-6 text-center text-sm text-[#6E7A7B]">
                {isFa ? "میلو در حال آماده‌سازی خلاصهٔ جلسه است..." : "Milo is preparing the summary..."}
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-[#6E7A7B]">
                    {isFa ? "خلاصهٔ اجرایی (قابل ویرایش توسط میزبان)" : "Executive summary (host editable)"}
                  </label>
                  <textarea
                    rows={3}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    className="asa4-input"
                    data-testid="review-summary-textarea"
                  />
                </div>

                {reviewMemory && (
                  <MeetingMemoryCard
                    memory={reviewMemory}
                    onUpdated={setReviewMemory}
                    onTaskChecked={() => triggerTali("task_completed")}
                  />
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => void handlePublishSummary()}
                    className="asa4-btn asa4-btn-teal !px-6 !py-3"
                    data-testid="approve-publish-summary-btn"
                  >
                    <IconCheck size={16} />
                    <span>
                      {publishing
                        ? isFa
                          ? "در حال انتشار..."
                          : "Publishing..."
                        : isFa
                          ? "تأیید و انتشار در آساتاک"
                          : "Approve & publish to AsaTalk"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setView({ kind: "home" })}
                    className="asa4-btn asa4-btn-ghost !py-3"
                  >
                    {isFa ? "ذخیرهٔ پیش‌نویس" : "Keep as draft"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ===================== SETTINGS ===================== */}
        {view.kind === "settings" && (
          <div className="asa4-page-enter mx-auto w-full max-w-xl space-y-5" data-testid="settings-view">
            <h1 className="asa4-display text-2xl text-[#17282C]">
              {isFa ? "تنظیمات و حساب" : "Settings & Account"}
            </h1>
            <div className="rounded-2xl border border-[#EADFD2] bg-[#FAF5EE] p-5 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#6E7A7B]">{isFa ? "نام" : "Name"}</span>
                <span className="font-bold">{user.displayName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6E7A7B]">{isFa ? "ایمیل" : "Email"}</span>
                <span className="asa4-mono text-xs">{user.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6E7A7B]">{isFa ? "نسخهٔ محصول" : "Version"}</span>
                <span className="asa4-mono rounded-full bg-[#DDEDEE] px-2.5 py-0.5 text-xs font-bold text-[#123F4B]">
                  {ASA_VERSION}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#6E7A7B]">Google Calendar / Sign-in</span>
                <span className="rounded-full bg-[#FDF1D6] px-2.5 py-0.5 text-xs font-semibold text-[#8A6116]">
                  {isFa ? "آداپتور نمایشی (Mock)" : "Mock adapter"}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setLocale(isFa ? "en" : "fa")}
                className="asa4-btn asa4-btn-ghost"
              >
                {isFa ? "تغییر زبان به English" : "Switch to فارسی"}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="asa4-btn asa4-btn-danger"
                data-testid="logout-btn"
              >
                {isFa ? "خروج از حساب" : "Sign out"}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="asa4-mobile-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className="asa4-mobile-nav-btn"
          data-active={entry === "talk" && (view.kind === "home" || view.kind === "channel")}
          onClick={() => switchEntry("talk")}
        >
          <IconChat size={18} />
          <span>{isFa ? "آساتاک" : "Talk"}</span>
        </button>
        <button
          type="button"
          className="asa4-mobile-nav-btn"
          data-active={entry === "meet" && view.kind === "home"}
          onClick={() => switchEntry("meet")}
        >
          <IconMeet size={18} />
          <span>{isFa ? "آسامیت" : "Meet"}</span>
        </button>
        <button
          type="button"
          className="asa4-mobile-nav-btn"
          data-active={view.kind === "calendar"}
          onClick={() => setView({ kind: "calendar" })}
        >
          <IconCalendar size={18} />
          <span>{isFa ? "تقویم" : "Calendar"}</span>
        </button>
        <button
          type="button"
          className="asa4-mobile-nav-btn"
          data-active={view.kind === "settings"}
          onClick={() => setView({ kind: "settings" })}
        >
          <IconSettings size={18} />
          <span>{isFa ? "تنظیمات" : "Settings"}</span>
        </button>
      </nav>

      {/* Floating PiP when browsing AsaTalk mid-meeting (Acceptance #7) */}
      {activeMeeting && (
        <MeetingPip
          title={activeMeeting.title}
          muted={muted}
          onMute={() => {
            const next = !muted;
            setMuted(next);
            sessionRef.current?.setMuted(next);
          }}
          onReturn={() =>
            setView({ kind: "room", meeting: activeMeeting, assistantOn: true })
          }
          onLeave={() => void leaveActiveMeeting()}
        />
      )}
    </div>
  );
}
