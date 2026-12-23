"use client";

import { useEffect, useRef, useState } from "react";
import type { PilotMeetingDetail } from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import { CamOffIcon, CamOnIcon, MicOffIcon, MicOnIcon } from "./dock-icons";

export function MeetingLobby({
  user,
  meeting,
  onJoin,
  onCancel,
}: {
  user: User;
  meeting: PilotMeetingDetail;
  onJoin: (opts: { micOn: boolean; camOn: boolean }) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const inside = meeting.participants.filter((item) => !item.leftAt);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { facingMode: "user" },
        });
        if (!alive) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        const audio = new AudioContext();
        const source = audio.createMediaStreamSource(stream);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((sum, value) => sum + value, 0) / data.length;
          setLevel(Math.min(5, Math.round(avg / 18)));
          raf = window.requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setError(
          "دسترسی به دوربین یا میکروفون ممکن نشد. می‌توانید بدون پیش‌نمایش وارد شوید.",
        );
      }
    })();
    return () => {
      alive = false;
      window.cancelAnimationFrame(raf);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    streamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = camOn;
    });
  }, [camOn, micOn]);

  return (
    <div className="asa-lobby" dir="rtl">
      <div className="asa-lobby-grid">
        <section className="asa-lobby-preview">
          {camOn ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="asa-mirror"
            />
          ) : (
            <div className="asa-lobby-avatar">
              {user.displayName.slice(0, 1)}
            </div>
          )}
          <div className="asa-vu" aria-hidden="true">
            {Array.from({ length: 5 }).map((_, index) => (
              <span key={index} data-on={index < level} />
            ))}
          </div>
          <div className="asa-lobby-toggles">
            <button
              type="button"
              className="asa-dock-btn"
              data-muted={!micOn}
              onClick={() => setMicOn((v) => !v)}
              aria-label="میکروفون"
            >
              {micOn ? <MicOnIcon /> : <MicOffIcon />}
            </button>
            <button
              type="button"
              className="asa-dock-btn"
              data-muted={!camOn}
              onClick={() => setCamOn((v) => !v)}
              aria-label="دوربین"
            >
              {camOn ? <CamOnIcon /> : <CamOffIcon />}
            </button>
          </div>
        </section>
        <section className="asa-lobby-ready">
          <div className="asa-mark">asa</div>
          <h1>{meeting.title}</h1>
          <p className="asa-slug">/meet/{meeting.roomCode}</p>
          <p>
            {inside.length === 0
              ? "شما اولین نفر هستید"
              : `${inside.length} نفر در جلسه هستند`}
          </p>
          {error && <p className="pilot-alert pilot-alert-error">{error}</p>}
          <button
            type="button"
            className="asa-join"
            onClick={() => {
              streamRef.current?.getTracks().forEach((track) => track.stop());
              onJoin({ micOn, camOn });
            }}
          >
            ورود به جلسه
          </button>
          <button type="button" className="pilot-ghost" onClick={onCancel}>
            بازگشت
          </button>
        </section>
      </div>
    </div>
  );
}
