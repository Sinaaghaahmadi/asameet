"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { talkApi } from "@/lib/talk/api";
import type { PilotMeetingSession } from "@/lib/talk/pilot-meeting-session";
import type {
  PilotChannelMessage,
  PilotMeetingDetail,
} from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import {
  AssistantState,
  LiveAssistantNote,
  MOCK_LIVE_NOTES,
  mockAnswerAssistantQuestion,
  transitionAssistant,
} from "@/lib/v4/assistant-machine";
import {
  CharacterMood,
  mapProductEventToCharacter,
} from "@/lib/v4/character-machine";
import { AsaCharacter } from "@/components/v4/asa-character";
import {
  AsaMark,
  IconAssistant,
  IconChat,
  IconCopy,
  IconSend,
} from "@/components/v4/asa-icons";
import {
  CamOffIcon,
  CamOnIcon,
  ChatIcon,
  FullscreenEnterIcon,
  FullscreenExitIcon,
  HandRaiseIcon,
  MicOffIcon,
  MicOnIcon,
  ParticipantsIcon,
  PhoneEndIcon,
  ScreenShareIcon,
  WhiteboardIcon,
} from "./dock-icons";
import { MeetingWhiteboard } from "./meeting-whiteboard";

function joinUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export function PilotMeetingRoom({
  user,
  meeting,
  session,
  muted,
  camera,
  initialAssistant = true,
  onMute,
  onCamera,
  onDock,
  onLeft,
  onEnded,
}: {
  user: User;
  meeting: PilotMeetingDetail;
  session: PilotMeetingSession;
  muted: boolean;
  camera: boolean;
  initialAssistant?: boolean;
  onMute: (muted: boolean) => void;
  onCamera: (on: boolean) => void;
  onDock: () => void;
  onLeft: () => void;
  onEnded: (meetingId: string) => void;
}) {
  const { locale, setLocale } = useI18n();
  const isFa = locale === "fa";

  const rootRef = useRef<HTMLDivElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const moodTimer = useRef<number | null>(null);

  const [live, setLive] = useState(meeting);
  const [sharing, setSharing] = useState(false);
  const [board, setBoard] = useState(false);
  const [sideTab, setSideTab] = useState<"notes" | "chat" | "people" | null>("notes");
  const [hand, setHand] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Room chat
  const [messages, setMessages] = useState<PilotChannelMessage[]>([]);
  const [draft, setDraft] = useState("");

  // AI Assistant state machine (off -> invited -> awaiting_consent -> listening <-> paused -> writing)
  const [assistantState, setAssistantState] = useState<AssistantState>(
    initialAssistant ? "awaiting_consent" : "off",
  );
  const [miloMood, setMiloMood] = useState<CharacterMood>(
    initialAssistant ? "listening" : "paused",
  );
  const [notes, setNotes] = useState<LiveAssistantNote[]>(MOCK_LIVE_NOTES);
  const [qaInput, setQaInput] = useState("");
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);

  function triggerMiloEvent(
    eventType:
      | "assistant_listening"
      | "assistant_note_taking"
      | "assistant_decision_logged"
      | "assistant_question_asked"
      | "assistant_answering"
      | "assistant_paused",
  ) {
    if (moodTimer.current) window.clearTimeout(moodTimer.current);
    const snap = mapProductEventToCharacter({ type: eventType }, "meet");
    setMiloMood(snap.mood);
    if (snap.returnAfterMs && snap.returnTo) {
      const nextMood = snap.returnTo.mood;
      moodTimer.current = window.setTimeout(() => setMiloMood(nextMood), snap.returnAfterMs);
    }
  }

  // Auto-grant consent after a brief beat if invited from lobby, or let user click consent
  useEffect(() => {
    if (assistantState === "awaiting_consent") {
      const id = window.setTimeout(() => {
        setAssistantState((s) => (s === "awaiting_consent" ? transitionAssistant(s, "GRANT_CONSENT") : s));
        triggerMiloEvent("assistant_listening");
      }, 1200);
      return () => window.clearTimeout(id);
    }
  }, [assistantState]);

  useEffect(() => {
    const t = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => {
      window.clearInterval(t);
      if (moodTimer.current) window.clearTimeout(moodTimer.current);
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLive(session.meeting);
      if (localRef.current) localRef.current.srcObject = session.localStream;
      if (remoteRef.current) remoteRef.current.srcObject = session.remoteStream;
    }, 400);
    return () => window.clearInterval(id);
  }, [session]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const data = await talkApi.meetingMessages(meeting.id);
        if (alive) setMessages(data.messages);
        await talkApi.meetingHeartbeat(meeting.id);
      } catch {
        /* keep */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 1500);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [meeting.id]);

  const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const secs = String(elapsed % 60).padStart(2, "0");
  const activePeople = live.participants.filter((p) => !p.leftAt);

  async function toggleShare() {
    const next = !sharing;
    const ok = await session.shareScreen(next);
    if (ok) {
      setSharing(next);
      void talkApi
        .track({
          eventName: "screen_share_toggled",
          roomId: meeting.id,
          properties: { enabled: next },
        })
        .catch(() => undefined);
    }
  }

  function toggleHand() {
    const next = !hand;
    setHand(next);
    session.setHandRaised(next);
  }

  async function toggleFullscreen() {
    const node = rootRef.current;
    if (!node) return;
    if (!document.fullscreenElement) {
      await node.requestFullscreen().catch(() => undefined);
      setFullscreen(true);
      void talkApi
        .track({
          eventName: "fullscreen_toggled",
          roomId: meeting.id,
          properties: { enabled: true },
        })
        .catch(() => undefined);
    } else {
      await document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
      void talkApi
        .track({
          eventName: "fullscreen_toggled",
          roomId: meeting.id,
          properties: { enabled: false },
        })
        .catch(() => undefined);
    }
  }

  function toggleAssistantPause() {
    if (assistantState === "listening") {
      setAssistantState(transitionAssistant(assistantState, "PAUSE"));
      triggerMiloEvent("assistant_paused");
    } else if (assistantState === "paused") {
      setAssistantState(transitionAssistant(assistantState, "RESUME"));
      triggerMiloEvent("assistant_listening");
    } else if (assistantState === "off") {
      setAssistantState("listening");
      triggerMiloEvent("assistant_listening");
    }
  }

  function logQuickDecision() {
    const nextNote: LiveAssistantNote = {
      id: `n-${Date.now()}`,
      kind: "decision",
      textFa: "تأیید نهایی نسخهٔ v4 پس از تست دونفره روی پیش‌نمایش.",
      textEn: "Approve v4 release after two-person preview verification.",
      metaFa: `${user.displayName} · ${mins}:${secs}`,
      metaEn: `${user.displayName} · ${mins}:${secs}`,
    };
    setNotes((prev) => [...prev, nextNote]);
    triggerMiloEvent("assistant_decision_logged");
  }

  function askAssistant(e: FormEvent) {
    e.preventDefault();
    const q = qaInput.trim();
    if (!q) return;
    setQaInput("");
    triggerMiloEvent("assistant_question_asked");
    window.setTimeout(() => {
      setQaAnswer(mockAnswerAssistantQuestion(q, isFa ? "fa" : "en"));
      triggerMiloEvent("assistant_answering");
    }, 650);
  }

  async function sendChat(e: FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    try {
      const res = await talkApi.sendMeetingMessage(meeting.id, body);
      setMessages((prev) => [...prev, res.message]);
      if (assistantState === "listening") {
        triggerMiloEvent("assistant_note_taking");
      }
    } catch {
      /* keep */
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl(live.joinPath));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  }

  async function handleEndForAll() {
    setAssistantState(transitionAssistant(assistantState, "FINISH_MEETING"));
    await talkApi.endMeeting(meeting.id).catch(() => undefined);
    onEnded(meeting.id);
  }

  return (
    <div
      ref={rootRef}
      className="asa4-stage asa4-page-enter h-dvh overflow-hidden"
      dir={isFa ? "rtl" : "ltr"}
      data-testid="meeting-room"
    >
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-3 border-b border-[#FFFBF6]/10 px-4 py-3 md:px-6">
        <div className="flex items-center gap-3">
          <AsaMark size={26} />
          <div>
            <h1 className="text-sm font-bold text-[#FFFBF6] md:text-base">{live.title}</h1>
            <div className="flex items-center gap-2 text-[11px] text-[#FFFBF6]/65">
              <span className="inline-block h-2 w-2 rounded-full bg-[#2FA36B]" />
              <span className="asa4-mono">{mins}:{secs}</span>
              <span>·</span>
              <span className="asa4-mono">{live.roomCode}</span>
            </div>
          </div>
          {assistantState !== "off" && (
            <span
              className="hidden items-center gap-1.5 rounded-full border border-[#4E9AA3]/40 bg-[#24697A]/35 px-3 py-1 text-xs text-[#DDEDEE] md:inline-flex"
              data-testid="assistant-status-pill"
              data-assistant-state={assistantState}
            >
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#4E9AA3]" />
              {assistantState === "paused"
                ? isFa
                  ? "دستیار متوقف است"
                  : "Assistant paused"
                : isFa
                  ? "دستیار در حال یادداشت است"
                  : "Assistant taking notes"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void copyLink()}
            className="asa4-btn !border-[#FFFBF6]/15 !bg-[#FFFBF6]/10 !px-3 !py-1.5 !text-xs !text-[#FFFBF6]"
            data-testid="copy-meeting-link-btn"
          >
            <IconCopy size={14} />
            <span>
              {copied
                ? isFa
                  ? "لینک کپی شد"
                  : "Copied"
                : isFa
                  ? "کپی لینک دعوت"
                  : "Copy link"}
            </span>
          </button>
          <button
            type="button"
            onClick={onDock}
            className="asa4-btn !border-[#FFFBF6]/15 !bg-[#FFFBF6]/10 !px-3 !py-1.5 !text-xs !text-[#FFFBF6]"
            data-testid="dock-to-talk-btn"
          >
            <IconChat size={14} />
            <span className="hidden sm:inline">
              {isFa ? "رفتن به آساتاک" : "Go to AsaTalk"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setLocale(isFa ? "en" : "fa")}
            className="asa4-btn !border-[#FFFBF6]/15 !bg-[#FFFBF6]/10 !px-2.5 !py-1.5 !text-xs !text-[#FFFBF6]"
          >
            {isFa ? "EN" : "فا"}
          </button>
        </div>
      </header>

      {/* Main Stage + Optional Side Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Video / Whiteboard Grid */}
        <main className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4 md:p-5">
          {board ? (
            <div className="flex-1 overflow-hidden rounded-2xl border border-[#FFFBF6]/15 bg-[#FFFBF6] text-[#17282C]">
              <MeetingWhiteboard meetingId={meeting.id} onPromote={(text) => { void talkApi.sendMeetingMessage(meeting.id, text); }} />
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Local participant */}
              <div className="asa4-stage-tile" data-speaking={!muted}>
                {camera ? (
                  <video
                    ref={localRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                    style={{ transform: "scaleX(-1)" }}
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#FDE6DE] text-2xl font-bold text-[#C9442F]">
                    {user.displayName.slice(0, 1)}
                  </div>
                )}
                <span className="absolute bottom-3 start-3 rounded-full bg-[#0F1E22]/80 px-3 py-1 text-xs font-medium text-[#FFFBF6]">
                  {user.displayName} ({isFa ? "شما" : "You"}) {hand ? "✋" : ""}
                </span>
              </div>

              {/* Remote participant */}
              <div className="asa4-stage-tile">
                <video
                  ref={remoteRef}
                  autoPlay
                  playsInline
                  className={session.remoteStream ? "h-full w-full object-cover" : "hidden"}
                />
                {!session.remoteStream && (
                  <div className="flex flex-col items-center gap-2 text-center">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#DDEDEE] text-2xl font-bold text-[#123F4B]">
                      {activePeople.find((p) => p.userId !== user.id)?.displayName.slice(0, 1) ||
                        (isFa ? "م" : "G")}
                    </div>
                    <p className="text-xs text-[#FFFBF6]/65">
                      {activePeople.length > 1
                        ? activePeople.find((p) => p.userId !== user.id)?.displayName
                        : isFa
                          ? "منتظر پیوستن نفر دوم با لینک دعوت..."
                          : "Waiting for second participant via invite link..."}
                    </p>
                  </div>
                )}
                <span className="absolute bottom-3 start-3 rounded-full bg-[#0F1E22]/80 px-3 py-1 text-xs font-medium text-[#FFFBF6]">
                  {activePeople.find((p) => p.userId !== user.id)?.displayName ||
                    (isFa ? "مهمان جلسه" : "Guest")}
                </span>
              </div>

              {/* Asa AI Assistant Tile (Milo — ONLY animated character in the room) */}
              {assistantState !== "off" && (
                <div
                  className="asa4-stage-tile sm:col-span-2"
                  data-assistant="true"
                  data-testid="assistant-milo-tile"
                >
                  <span
                    className="asa4-assistant-state absolute top-3 end-3"
                    data-mood={miloMood}
                    data-testid="assistant-state-label"
                  >
                    {miloMood === "paused"
                      ? isFa
                        ? "متوقف"
                        : "Paused"
                      : miloMood === "typing"
                        ? isFa
                          ? "در حال نوشتن"
                          : "Taking notes"
                        : miloMood === "nod"
                          ? isFa
                            ? "تصمیم ثبت شد"
                            : "Decision logged"
                          : isFa
                            ? "در حال شنیدن"
                            : "Listening"}
                  </span>
                  <span className="asa4-assistant-halo" aria-hidden="true" />
                  <div className="flex flex-col items-center gap-2 py-4">
                    <AsaCharacter who="mimo" mood={miloMood} size={108} />
                    <span className="text-xs text-[#DDEDEE]/80">
                      {isFa ? "دستیار جلسه (میلو)" : "Meeting Assistant (Milo)"}
                    </span>
                  </div>
                  <span className="absolute bottom-3 start-3 inline-flex items-center gap-1.5 rounded-full bg-[#0F1E22]/80 px-3 py-1 text-xs font-medium text-[#FFFBF6]">
                    <IconAssistant size={13} />
                    <span>{isFa ? "دستیار آسا · نمونه" : "Asa Assistant · Mock"}</span>
                  </span>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Side Drawer: Live Notes / Chat / Participants */}
        {sideTab && (
          <aside className="hidden w-80 shrink-0 flex-col border-s border-[#FFFBF6]/10 bg-[#12262C] md:flex">
            <div className="flex items-center justify-between border-b border-[#FFFBF6]/10 px-4 py-3">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["notes", isFa ? "یادداشت زنده" : "Live notes"],
                    ["chat", isFa ? "چت" : "Chat"],
                    ["people", `${isFa ? "افراد" : "People"} (${activePeople.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSideTab(id)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                      sideTab === id
                        ? "bg-[#24697A] text-white"
                        : "text-[#FFFBF6]/65 hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSideTab(null)}
                className="text-xs text-[#FFFBF6]/60 hover:text-white"
              >
                ✕
              </button>
            </div>

            {sideTab === "notes" && (
              <div className="flex min-h-0 flex-1 flex-col p-3.5">
                <div className="mb-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleAssistantPause}
                    className="asa4-btn flex-1 !border-[#FFFBF6]/15 !bg-[#FFFBF6]/10 !py-1.5 !text-xs !text-[#FFFBF6]"
                    data-testid="assistant-pause-btn"
                  >
                    {assistantState === "paused"
                      ? isFa
                        ? "ادامهٔ دستیار"
                        : "Resume"
                      : isFa
                        ? "توقف موقت"
                        : "Pause"}
                  </button>
                  <button
                    type="button"
                    onClick={logQuickDecision}
                    className="asa4-btn asa4-btn-teal flex-1 !py-1.5 !text-xs"
                    data-testid="assistant-log-decision-btn"
                  >
                    {isFa ? "+ ثبت تصمیم" : "+ Log decision"}
                  </button>
                </div>

                <div className="flex-1 space-y-2.5 overflow-y-auto">
                  {notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl border border-[#FFFBF6]/10 bg-[#183138] p-3 text-xs"
                    >
                      <span
                        className="inline-block rounded-md px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          background:
                            n.kind === "decision"
                              ? "rgba(47,163,107,0.22)"
                              : n.kind === "task"
                                ? "rgba(36,105,122,0.45)"
                                : "rgba(242,184,75,0.22)",
                          color:
                            n.kind === "decision"
                              ? "#6EE7B7"
                              : n.kind === "task"
                                ? "#99D5DE"
                                : "#FCD34D",
                        }}
                      >
                        {n.kind === "decision"
                          ? isFa
                            ? "تصمیم"
                            : "Decision"
                          : n.kind === "task"
                            ? isFa
                              ? "کار"
                              : "Task"
                            : isFa
                              ? "سؤال باز"
                              : "Question"}
                      </span>
                      <p className="mt-1.5 leading-relaxed text-[#FFFBF6]">
                        {isFa ? n.textFa : n.textEn}
                      </p>
                      <p className="mt-1 text-[10.5px] text-[#FFFBF6]/55">
                        {isFa ? n.metaFa : n.metaEn}
                      </p>
                    </div>
                  ))}
                  {qaAnswer && (
                    <div className="rounded-xl border border-[#4E9AA3]/40 bg-[#1D434D] p-3 text-xs text-[#FFFBF6]">
                      <strong className="block text-[10.5px] text-[#99D5DE]">
                        {isFa ? "پاسخ میلو:" : "Milo:"}
                      </strong>
                      <p className="mt-1 leading-relaxed">{qaAnswer}</p>
                    </div>
                  )}
                </div>

                <form onSubmit={askAssistant} className="mt-3 flex items-center gap-2">
                  <input
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder={
                      isFa ? "تا الان چه تصمیم‌هایی گرفتیم؟" : "Ask Milo about the meeting..."
                    }
                    className="w-full rounded-xl border border-[#FFFBF6]/15 bg-[#0F1E22] px-3 py-2 text-xs text-[#FFFBF6] outline-none"
                    data-testid="assistant-qa-input"
                  />
                  <button
                    type="submit"
                    className="asa4-dock-btn !h-9 !w-9 shrink-0"
                    data-active="true"
                    aria-label="Ask"
                  >
                    <IconSend size={14} />
                  </button>
                </form>
              </div>
            )}

            {sideTab === "chat" && (
              <div className="flex min-h-0 flex-1 flex-col p-3.5">
                <div className="flex-1 space-y-2 overflow-y-auto">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-[#FFFBF6]/10 bg-[#183138] p-2.5 text-xs"
                    >
                      <div className="font-bold text-[#99D5DE]">
                        {m.senderName || (isFa ? "کاربر" : "User")}
                      </div>
                      <p className="mt-1 text-[#FFFBF6]">{m.body}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={(e) => void sendChat(e)} className="mt-3 flex items-center gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={isFa ? "پیام در جلسه..." : "Message in meeting..."}
                    className="w-full rounded-xl border border-[#FFFBF6]/15 bg-[#0F1E22] px-3 py-2 text-xs text-[#FFFBF6] outline-none"
                    data-testid="room-chat-input"
                  />
                  <button
                    type="submit"
                    className="asa4-dock-btn !h-9 !w-9 shrink-0"
                    data-active="true"
                    aria-label="Send"
                  >
                    <IconSend size={14} />
                  </button>
                </form>
              </div>
            )}

            {sideTab === "people" && (
              <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
                {activePeople.map((p) => (
                  <div
                    key={p.userId}
                    className="flex items-center justify-between rounded-xl border border-[#FFFBF6]/10 bg-[#183138] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-[#FFFBF6]">{p.displayName}</span>
                    <span className="rounded-full bg-[#2FA36B]/20 px-2 py-0.5 text-[10px] text-[#6EE7B7]">
                      {isFa ? "حاضر" : "In room"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Floating Control Dock */}
      <footer className="flex items-center justify-center px-3 py-3">
        <div className="asa4-dock" role="toolbar" aria-label="Meeting controls">
          <button
            type="button"
            className="asa4-dock-btn"
            data-muted={muted}
            onClick={() => onMute(!muted)}
            aria-label={isFa ? "میکروفون" : "Microphone"}
            data-testid="dock-mic-btn"
          >
            {muted ? <MicOffIcon /> : <MicOnIcon />}
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-muted={!camera}
            onClick={() => onCamera(!camera)}
            aria-label={isFa ? "دوربین" : "Camera"}
            data-testid="dock-cam-btn"
          >
            {camera ? <CamOnIcon /> : <CamOffIcon />}
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={sharing}
            onClick={() => void toggleShare()}
            aria-label={isFa ? "اشتراک صفحه" : "Share screen"}
            data-testid="dock-share-btn"
          >
            <ScreenShareIcon />
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={board}
            onClick={() => setBoard((v) => !v)}
            aria-label={isFa ? "وایت‌بورد" : "Whiteboard"}
            data-testid="dock-board-btn"
          >
            <WhiteboardIcon />
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={hand}
            onClick={toggleHand}
            aria-label={isFa ? "بلند کردن دست" : "Raise hand"}
          >
            <HandRaiseIcon />
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={sideTab === "chat"}
            onClick={() => setSideTab((s) => (s === "chat" ? null : "chat"))}
            aria-label={isFa ? "چت" : "Chat"}
            data-testid="dock-chat-btn"
          >
            <ChatIcon />
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={sideTab === "people"}
            onClick={() => setSideTab((s) => (s === "people" ? null : "people"))}
            aria-label={isFa ? "شرکت‌کنندگان" : "Participants"}
            data-testid="dock-people-btn"
          >
            <ParticipantsIcon />
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={sideTab === "notes"}
            onClick={() => setSideTab((s) => (s === "notes" ? null : "notes"))}
            aria-label={isFa ? "دستیار جلسه" : "Assistant"}
            data-testid="dock-assistant-btn"
          >
            <IconAssistant size={18} />
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-active={fullscreen}
            onClick={() => void toggleFullscreen()}
            aria-label={isFa ? "تمام‌صفحه" : "Fullscreen"}
            data-testid="dock-fullscreen-btn"
          >
            {fullscreen ? <FullscreenExitIcon /> : <FullscreenEnterIcon />}
          </button>
          <button
            type="button"
            className="asa4-dock-btn"
            data-danger="true"
            onClick={() => setLeaveOpen(true)}
            aria-label={isFa ? "خروج از جلسه" : "Leave meeting"}
            data-testid="dock-leave-btn"
          >
            <PhoneEndIcon />
          </button>
        </div>
      </footer>

      {/* Leave / End Confirmation Modal */}
      {leaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="asa4-card-enter w-full max-w-sm rounded-2xl border border-[#FFFBF6]/15 bg-[#162B31] p-6 text-[#FFFBF6] shadow-2xl">
            <h3 className="asa4-display text-lg">
              {isFa ? "خروج از جلسه" : "Leave meeting"}
            </h3>
            <p className="mt-1.5 text-xs text-[#FFFBF6]/75">
              {isFa
                ? "می‌توانید فقط خودتان خارج شوید یا جلسه را برای همه پایان دهید و خلاصهٔ دستیار را مرور کنید."
                : "Leave the call yourself, or end for everyone and review Asa's draft summary."}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleEndForAll()}
                className="asa4-btn asa4-btn-coral w-full"
                data-testid="end-meeting-for-all-btn"
              >
                {isFa ? "پایان جلسه و مرور خلاصهٔ دستیار" : "End meeting & review summary"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaveOpen(false);
                  onLeft();
                }}
                className="asa4-btn !border-[#FFFBF6]/15 !bg-[#FFFBF6]/10 !text-[#FFFBF6]"
                data-testid="leave-only-btn"
              >
                {isFa ? "فقط خروج من (بازگشت ممکن است)" : "Just leave (can rejoin)"}
              </button>
              <button
                type="button"
                onClick={() => setLeaveOpen(false)}
                className="asa4-btn !bg-transparent !text-[#FFFBF6]/70"
              >
                {isFa ? "انصراف" : "Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
