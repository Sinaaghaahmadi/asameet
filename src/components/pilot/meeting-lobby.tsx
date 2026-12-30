"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { PilotMeetingDetail } from "@/lib/pilot/types";
import type { User } from "@/lib/types";
import { CamOffIcon, CamOnIcon, MicOffIcon, MicOnIcon } from "./dock-icons";
import { AsaCharacter } from "@/components/v4/asa-character";
import { AsaWordmark, IconAssistant } from "@/components/v4/asa-icons";

export function MeetingLobby({
  user,
  meeting,
  onJoin,
  onCancel,
}: {
  user: User;
  meeting: PilotMeetingDetail;
  onJoin: (opts: {
    micOn: boolean;
    camOn: boolean;
    inviteAssistant?: boolean;
    audioDeviceId?: string;
    videoDeviceId?: string;
  }) => void;
  onCancel: () => void;
}) {
  const { locale } = useI18n();
  const isFa = locale === "fa";

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [inviteAssistant, setInviteAssistant] = useState(true);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const [admitting, setAdmitting] = useState(false);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudio, setSelectedAudio] = useState("");
  const [selectedVideo, setSelectedVideo] = useState("");

  const inside = meeting.participants.filter((item) => !item.leftAt);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    (async () => {
      try {
        if (navigator.mediaDevices?.enumerateDevices) {
          const devs = await navigator.mediaDevices.enumerateDevices();
          if (alive) {
            setAudioDevices(devs.filter((d) => d.kind === "audioinput"));
            setVideoDevices(devs.filter((d) => d.kind === "videoinput"));
          }
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedAudio ? { deviceId: { ideal: selectedAudio } } : true,
          video: selectedVideo
            ? { deviceId: { ideal: selectedVideo } }
            : { facingMode: "user" },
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
          isFa
            ? "دسترسی به دوربین یا میکروفون ممکن نشد. می‌توانید بدون پیش‌نمایش وارد شوید."
            : "Camera or microphone unavailable. You can still join without preview.",
        );
      }
    })();
    return () => {
      alive = false;
      window.cancelAnimationFrame(raf);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [isFa, selectedAudio, selectedVideo]);

  useEffect(() => {
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
    streamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = camOn;
    });
  }, [camOn, micOn]);

  function handleJoin() {
    setAdmitting(true);
    window.setTimeout(() => {
      onJoin({
        micOn,
        camOn,
        inviteAssistant,
        audioDeviceId: selectedAudio || undefined,
        videoDeviceId: selectedVideo || undefined,
      });
    }, 320);
  }

  return (
    <div className="asa4-stage asa4-page-enter p-4 md:p-8" dir={isFa ? "rtl" : "ltr"}>
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="rounded-full bg-[#FFFBF6]/95 px-3.5 py-1.5">
          <AsaWordmark entry="meet" />
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="asa4-btn !border-[#FFFBF6]/15 !bg-[#FFFBF6]/10 !text-[#FFFBF6]"
        >
          {isFa ? "بازگشت" : "Back"}
        </button>
      </header>

      <div className="mx-auto my-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 py-6 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Camera Preview */}
        <section className="asa4-stage-tile aspect-video flex-col p-4">
          {camOn && !error ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full rounded-2xl object-cover"
              style={{ transform: "scaleX(-1)" }}
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#24697A] text-3xl font-bold text-[#FFFBF6]">
              {user.displayName.slice(0, 1)}
            </div>
          )}

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              className="asa4-dock-btn"
              data-muted={!micOn}
              onClick={() => setMicOn((v) => !v)}
              aria-label={isFa ? "میکروفون" : "Microphone"}
            >
              {micOn ? <MicOnIcon /> : <MicOffIcon />}
            </button>
            <button
              type="button"
              className="asa4-dock-btn"
              data-muted={!camOn}
              onClick={() => setCamOn((v) => !v)}
              aria-label={isFa ? "دوربین" : "Camera"}
            >
              {camOn ? <CamOnIcon /> : <CamOffIcon />}
            </button>
            <div className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <span
                  key={i}
                  className="inline-block h-3 w-1.5 rounded-full transition-opacity"
                  style={{
                    background: i < level ? "#2FA36B" : "rgba(255,251,246,0.2)",
                  }}
                />
              ))}
            </div>
          </div>

          {error && <p className="mt-2 text-center text-xs text-[#F2B84B]">{error}</p>}
        </section>

        {/* Waiting Room / Milo State Card (single primary character moment on screen) */}
        <section className="asa4-card-enter flex flex-col items-center rounded-[24px] border border-[#FFFBF6]/12 bg-[#162B31]/90 p-6 text-center">
          <AsaCharacter
            who="mimo"
            mood={admitting ? "wave" : "waiting"}
            size={112}
          />
          <h1 className="asa4-display mt-3 text-2xl text-[#FFFBF6]">
            {meeting.title}
          </h1>
          <p className="mt-1 text-xs text-[#FFFBF6]/70">
            {inside.length > 0
              ? isFa
                ? `${inside.length} نفر هم‌اکنون در جلسه هستند`
                : `${inside.length} participant(s) currently in the room`
              : isFa
                ? "اتاق انتظار آماده است — میلو منتظر ورود شماست."
                : "Waiting room ready — Milo is waiting for you to join."}
          </p>

          {/* Device selectors (Acceptance #5) */}
          <div className="mt-4 w-full space-y-2 text-start">
            {audioDevices.length > 0 && (
              <label className="block text-[11px] text-[#FFFBF6]/70">
                {isFa ? "میکروفون" : "Microphone"}
                <select
                  value={selectedAudio}
                  onChange={(e) => setSelectedAudio(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#FFFBF6]/15 bg-[#0F1E22] px-3 py-2 text-xs text-[#FFFBF6]"
                  data-testid="lobby-audio-select"
                >
                  <option value="">{isFa ? "پیش‌فرض سیستم" : "System default"}</option>
                  {audioDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Mic ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {videoDevices.length > 0 && (
              <label className="block text-[11px] text-[#FFFBF6]/70">
                {isFa ? "دوربین" : "Camera"}
                <select
                  value={selectedVideo}
                  onChange={(e) => setSelectedVideo(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#FFFBF6]/15 bg-[#0F1E22] px-3 py-2 text-xs text-[#FFFBF6]"
                  data-testid="lobby-video-select"
                >
                  <option value="">{isFa ? "پیش‌فرض سیستم" : "System default"}</option>
                  {videoDevices.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* AI Assistant invite toggle */}
          <label className="mt-4 flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#FFFBF6]/12 bg-[#0F1E22]/70 px-3.5 py-2.5 text-xs text-[#FFFBF6]">
            <span className="inline-flex items-center gap-2">
              <IconAssistant size={16} />
              <span>{isFa ? "حضور دستیار یادداشت‌بردار آسا" : "Invite Asa note-taking assistant"}</span>
            </span>
            <input
              type="checkbox"
              checked={inviteAssistant}
              onChange={(e) => setInviteAssistant(e.target.checked)}
              className="h-4 w-4 accent-[#24697A]"
              data-testid="lobby-assistant-toggle"
            />
          </label>

          <button
            type="button"
            onClick={handleJoin}
            className="asa4-btn asa4-btn-teal mt-5 w-full !py-3"
            data-testid="lobby-join-btn"
          >
            {isFa ? "ورود به جلسه" : "Join meeting"}
          </button>

          <p className="asa4-mono mt-3 text-[11px] text-[#FFFBF6]/50">
            {meeting.roomCode}
          </p>
        </section>
      </div>
    </div>
  );
}
