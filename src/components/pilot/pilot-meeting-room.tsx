"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { talkApi } from "@/lib/talk/api";
import {
  PilotMeetingSession,
  type PilotMeetingPhase,
} from "@/lib/talk/pilot-meeting-session";
import type {
  PilotChannelMessage,
  PilotMeetingDetail,
  PilotMeetingSummary,
} from "@/lib/pilot/types";
import type { User } from "@/lib/types";

function joinUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export function PilotMeetingRoom({
  user,
  meeting,
  onEnded,
  onLeft,
}: {
  user: User;
  meeting: PilotMeetingDetail;
  onEnded: (summary: PilotMeetingSummary | null, meetingId: string) => void;
  onLeft: () => void;
}) {
  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const sessionRef = useRef<PilotMeetingSession | null>(null);
  const [live, setLive] = useState(meeting);
  const [phase, setPhase] = useState<PilotMeetingPhase>("connecting");
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState(true);
  const [mediaError, setMediaError] = useState("");
  const [copied, setCopied] = useState(false);
  const [messages, setMessages] = useState<PilotChannelMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [chatError, setChatError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const session = new PilotMeetingSession(meeting, user.id, {
      onPhase: (next) => setPhase(next),
      onLocalStream: (stream) => {
        if (localRef.current) localRef.current.srcObject = stream;
      },
      onRemoteStream: (stream) => {
        if (remoteRef.current) remoteRef.current.srcObject = stream;
      },
      onMeeting: (next) => setLive(next),
      onMediaError: (message) => setMediaError(message),
    });
    sessionRef.current = session;
    void session.begin();
    return () => {
      session.dispose();
      sessionRef.current = null;
    };
    // The room is bound to one meeting id for its lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meeting.id, user.id]);

  useEffect(() => {
    if (phase !== "ended") return;
    let alive = true;
    (async () => {
      try {
        const summary = await talkApi.meetingSummary(meeting.id);
        if (alive) onEnded(summary, meeting.id);
      } catch {
        if (alive) onEnded(null, meeting.id);
      }
    })();
    return () => {
      alive = false;
    };
  }, [meeting.id, onEnded, phase]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const data = await talkApi.meetingMessages(meeting.id);
        if (alive) setMessages(data.messages);
      } catch {
        /* keep last transcript */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 1500);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [meeting.id]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(joinUrl(live.joinPath));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setChatError("کپی لینک انجام نشد.");
    }
  }

  async function sendChat(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    setChatError("");
    try {
      const result = await talkApi.sendMeetingMessage(meeting.id, body);
      setMessages((current) => [...current, result.message]);
      setDraft("");
    } catch {
      setChatError("ارسال پیام انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function endMeeting() {
    setBusy(true);
    try {
      const result = await talkApi.endMeeting(meeting.id);
      await sessionRef.current?.hangup(false);
      onEnded(result.summary, meeting.id);
    } catch {
      setChatError("پایان جلسه انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function leaveMeeting() {
    await sessionRef.current?.hangup(false);
    onLeft();
  }

  const remote = live.participants.find(
    (item) => item.userId !== user.id && !item.leftAt,
  );
  const phaseLabel =
    phase === "connected"
      ? "متصل"
      : phase === "waiting"
        ? "در انتظار پیوستن نفر دوم"
        : phase === "ended"
          ? "پایان یافته"
          : "در حال اتصال";

  return (
    <div className="pilot-room" dir="rtl">
      <div className="pilot-room-head">
        <div>
          <h1 className="pilot-title">{live.title}</h1>
          <p className="pilot-sub" style={{ marginBottom: 0 }}>
            وضعیت: {phaseLabel}
            {remote ? ` · ${remote.displayName} در جلسه است` : ""}
          </p>
        </div>
        <div className="pilot-room-link">
          <code dir="ltr">{joinUrl(live.joinPath)}</code>
          <button
            type="button"
            className="pilot-cta pilot-cta-inline"
            onClick={() => void copyLink()}
          >
            {copied ? "کپی شد" : "کپی لینک ورود"}
          </button>
        </div>
      </div>

      {mediaError && (
        <p className="pilot-alert pilot-alert-error" role="alert">
          {mediaError}
        </p>
      )}

      <div className="pilot-room-grid">
        <div className="pilot-stage">
          <div className="pilot-tile">
            <video ref={remoteRef} autoPlay playsInline />
            <span>{remote?.displayName || "در انتظار شرکت‌کننده دوم"}</span>
          </div>
          <div className="pilot-tile">
            <video ref={localRef} autoPlay playsInline muted />
            <span>{user.displayName} (شما)</span>
          </div>
          <div className="pilot-room-controls">
            <button
              type="button"
              className="pilot-ghost"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                sessionRef.current?.setMuted(next);
              }}
            >
              {muted ? "وصل میکروفون" : "قطع میکروفون"}
            </button>
            <button
              type="button"
              className="pilot-ghost"
              onClick={() => {
                const next = !camera;
                setCamera(next);
                sessionRef.current?.setCamera(next);
              }}
            >
              {camera ? "قطع دوربین" : "وصل دوربین"}
            </button>
            <button
              type="button"
              className="pilot-ghost"
              onClick={() => void leaveMeeting()}
            >
              خروج از جلسه
            </button>
            <button
              type="button"
              className="pilot-cta pilot-cta-inline"
              disabled={busy}
              onClick={() => void endMeeting()}
            >
              پایان جلسه
            </button>
          </div>
        </div>

        <aside className="pilot-room-chat">
          <h2>گفتگوی جلسه</h2>
          <div className="pilot-room-messages">
            {messages.map((item) => (
              <div key={item.id} className="pilot-msg">
                <strong>{item.senderName || "سیستم"}: </strong>
                {item.body}
              </div>
            ))}
          </div>
          {chatError && (
            <p className="pilot-alert pilot-alert-error" role="alert">
              {chatError}
            </p>
          )}
          <form
            className="pilot-composer"
            onSubmit={(event) => void sendChat(event)}
          >
            <input
              className="pilot-input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="پیام جلسه را بنویسید"
            />
            <button
              className="pilot-cta pilot-cta-inline"
              type="submit"
              disabled={busy || !draft.trim()}
            >
              ارسال
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
