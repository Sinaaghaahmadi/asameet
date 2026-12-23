"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { talkApi } from "@/lib/talk/api";
import type { PilotMeetingSession } from "@/lib/talk/pilot-meeting-session";
import type {
  PilotChannelMessage,
  PilotMeetingDetail,
} from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import {
  CamOffIcon,
  CamOnIcon,
  ChatIcon,
  ChevronUpIcon,
  FullscreenEnterIcon,
  FullscreenExitIcon,
  HandRaiseIcon,
  MicOffIcon,
  MicOnIcon,
  MoreIcon,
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
  onMute: (muted: boolean) => void;
  onCamera: (on: boolean) => void;
  onDock: () => void;
  onLeft: () => void;
  onEnded: (meetingId: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(meeting);
  const [sharing, setSharing] = useState(false);
  const [board, setBoard] = useState(false);
  const [chatOpen, setChatOpen] = useState(true);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [hand, setHand] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [messages, setMessages] = useState<PilotChannelMessage[]>([]);
  const [draft, setDraft] = useState("");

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

  async function toggleShare() {
    const next = !sharing;
    const ok = await session.shareScreen(next);
    if (ok) setSharing(next);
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
      void talkApi.track({
        eventName: "fullscreen_toggled",
        roomId: meeting.id,
        properties: { enabled: true },
      });
    } else {
      await document.exitFullscreen().catch(() => undefined);
      setFullscreen(false);
      void talkApi.track({
        eventName: "fullscreen_toggled",
        roomId: meeting.id,
        properties: { enabled: false },
      });
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === "m") onMute(!muted);
      if (key === "v") onCamera(!camera);
      if (key === "s") void toggleShare();
      if (key === "w") setBoard((value) => !value);
      if (key === "h") toggleHand();
      if (key === "c") setChatOpen((value) => !value);
      if (key === "p") setPeopleOpen((value) => !value);
      if (key === "f") void toggleFullscreen();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function sendChat(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    const result = await talkApi.sendMeetingMessage(meeting.id, body);
    setMessages((current) => [...current, result.message]);
    setDraft("");
  }

  const remote = live.participants.find(
    (item) => item.userId !== user.id && !item.leftAt,
  );

  return (
    <div className="asa-stage" ref={rootRef} dir="rtl">
      <header className="asa-hud">
        <button type="button" className="pilot-ghost" onClick={onDock}>
          بازگشت به فضای کار
        </button>
        <div>
          <span className="asa-live-dot" /> {live.title}
        </div>
        <button
          type="button"
          className="pilot-ghost"
          onClick={() => {
            void navigator.clipboard.writeText(joinUrl(live.joinPath));
            setCopied(true);
          }}
        >
          {copied ? "کپی شد" : "کپی لینک ورود"}
        </button>
      </header>

      {sharing && (
        <div className="asa-share-pill">
          در حال اشتراک‌گذاری صفحه
          <button type="button" onClick={() => void toggleShare()}>
            توقف
          </button>
        </div>
      )}

      <div className="asa-stage-main" data-board={board || sharing}>
        {board ? (
          <MeetingWhiteboard
            meetingId={meeting.id}
            onPromote={(text) => {
              void talkApi.sendWhiteboardOp(meeting.id, {
                type: "promote",
                text,
              });
            }}
          />
        ) : (
          <div className="asa-grid">
            <div className="asa-tile">
              <video ref={remoteRef} autoPlay playsInline />
              <span>{remote?.displayName || "در انتظار شرکت‌کننده دوم"}</span>
            </div>
            <div className="asa-tile">
              <video
                ref={localRef}
                autoPlay
                playsInline
                muted
                className="asa-mirror"
              />
              <span>{user.displayName}</span>
            </div>
          </div>
        )}
        {chatOpen && (
          <aside className="asa-drawer">
            <h2>چت کانال</h2>
            <div className="asa-drawer-msgs">
              {messages.map((item) => (
                <div key={item.id} className="pilot-msg">
                  <strong>{item.senderName || "سیستم"}: </strong>
                  {item.body}
                </div>
              ))}
            </div>
            <form
              className="pilot-composer"
              onSubmit={(event) => void sendChat(event)}
            >
              <input
                className="pilot-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="پیام جلسه"
              />
              <button className="pilot-cta pilot-cta-inline" type="submit">
                ارسال
              </button>
            </form>
          </aside>
        )}
        {peopleOpen && (
          <aside className="asa-drawer">
            <h2>شرکت‌کنندگان</h2>
            {live.participants.map((item) => (
              <div key={item.userId} className="pilot-msg">
                {item.displayName}
                {item.leftAt ? " · خارج شده" : " · حاضر"}
              </div>
            ))}
          </aside>
        )}
      </div>

      <div className="asa-dock">
        <div className="asa-split">
          <button
            type="button"
            className="asa-dock-btn"
            data-muted={muted}
            onClick={() => onMute(!muted)}
            title="بی‌صدا M"
          >
            {muted ? <MicOffIcon /> : <MicOnIcon />}
          </button>
          <button
            type="button"
            className="asa-dock-chevron"
            aria-label="دستگاه صدا"
          >
            <ChevronUpIcon />
          </button>
        </div>
        <div className="asa-split">
          <button
            type="button"
            className="asa-dock-btn"
            data-muted={!camera}
            onClick={() => onCamera(!camera)}
            title="دوربین V"
          >
            {camera ? <CamOnIcon /> : <CamOffIcon />}
          </button>
          <button
            type="button"
            className="asa-dock-chevron"
            aria-label="دستگاه تصویر"
          >
            <ChevronUpIcon />
          </button>
        </div>
        <span className="asa-dock-div" />
        <button
          type="button"
          className="asa-dock-btn"
          data-live={sharing}
          onClick={() => void toggleShare()}
          title="اشتراک صفحه S"
        >
          <ScreenShareIcon />
        </button>
        <button
          type="button"
          className="asa-dock-btn"
          data-active={board}
          onClick={() => setBoard((value) => !value)}
          title="وایت‌برد W"
        >
          <WhiteboardIcon />
        </button>
        <button
          type="button"
          className="asa-dock-btn"
          data-warn={hand}
          onClick={toggleHand}
          title="دست H"
        >
          <HandRaiseIcon />
        </button>
        <span className="asa-dock-div" />
        <button
          type="button"
          className="asa-dock-btn"
          data-active={chatOpen}
          onClick={() => setChatOpen((value) => !value)}
          title="چت C"
        >
          <ChatIcon />
        </button>
        <button
          type="button"
          className="asa-dock-btn"
          data-active={peopleOpen}
          onClick={() => setPeopleOpen((value) => !value)}
          title="شرکت‌کنندگان P"
        >
          <ParticipantsIcon />
        </button>
        <button
          type="button"
          className="asa-dock-btn"
          data-active={fullscreen}
          onClick={() => void toggleFullscreen()}
          title="تمام‌صفحه F"
        >
          {fullscreen ? <FullscreenExitIcon /> : <FullscreenEnterIcon />}
        </button>
        <button
          type="button"
          className="asa-dock-btn"
          title="گزینه‌های بیشتر"
          onClick={() => session.sendReaction("👍")}
        >
          <MoreIcon />
        </button>
        <span className="asa-dock-div" />
        <div className="asa-leave-wrap">
          <button
            type="button"
            className="asa-dock-btn asa-dock-end"
            onClick={() => setLeaveOpen((value) => !value)}
            title="خروج یا پایان"
          >
            <PhoneEndIcon />
          </button>
          {leaveOpen && (
            <div className="asa-leave-menu">
              <button
                type="button"
                onClick={() => {
                  void session.hangup(false);
                  onLeft();
                }}
              >
                خروج از جلسه
              </button>
              <button
                type="button"
                className="asa-danger"
                onClick={() => {
                  void talkApi.endMeeting(meeting.id).then(() => {
                    session.dispose();
                    onEnded(meeting.id);
                  });
                }}
              >
                پایان جلسه برای همه
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
