"use client";

/**
 * Two-person pilot meeting over WebRTC.
 * Signalling is the Neon `meeting_signals` mailbox polled through
 * `/api/meetings/:id/signals`. No LiveKit or other media server is required.
 * Public STUN is enough on the same network; optional TURN can be supplied
 * with NEXT_PUBLIC_TURN_URL / _USER / _PASS.
 */
import { talkApi } from "@/lib/talk/api";
import { getCallMedia } from "@/lib/talk/webrtc";
import type { PilotMeetingDetail } from "@/lib/pilot/types";

export type PilotMeetingPhase =
  "connecting" | "waiting" | "connected" | "ended";

export interface PilotMeetingEvents {
  onPhase: (phase: PilotMeetingPhase, reason?: string) => void;
  onLocalStream: (stream: MediaStream | null) => void;
  onRemoteStream: (stream: MediaStream | null) => void;
  onMeeting: (meeting: PilotMeetingDetail) => void;
  onMediaError: (message: string) => void;
  onRemoteShare?: (sharing: boolean) => void;
  onReaction?: (emoji: string, from: string) => void;
}

function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];
  const turn = process.env.NEXT_PUBLIC_TURN_URL;
  if (turn) {
    servers.push({
      urls: turn.split(",").map((item) => item.trim()),
      username: process.env.NEXT_PUBLIC_TURN_USER,
      credential: process.env.NEXT_PUBLIC_TURN_PASS,
    });
  }
  return servers;
}

export class PilotMeetingSession {
  phase: PilotMeetingPhase = "connecting";
  private pc: RTCPeerConnection | null = null;
  private local: MediaStream | null = null;
  private remote: MediaStream | null = null;
  private cursor = 0;
  private pollTimer: number | null = null;
  private alive = true;
  private pendingIce: RTCIceCandidateInit[] = [];
  private peerId: string | null = null;
  private makingOffer = false;
  private cameraTrack: MediaStreamTrack | null = null;
  private screenTrack: MediaStreamTrack | null = null;
  sharing = false;
  meeting: PilotMeetingDetail;

  get localStream() {
    return this.local;
  }

  get remoteStream() {
    return this.remote;
  }

  constructor(
    meeting: PilotMeetingDetail,
    private readonly myId: string,
    private readonly ev: PilotMeetingEvents,
  ) {
    this.meeting = meeting;
  }

  async begin(): Promise<void> {
    this.setPhase("connecting");
    try {
      const got = await getCallMedia(true);
      this.local = got.stream;
      this.cameraTrack = this.local.getVideoTracks()[0] ?? null;
      this.ev.onLocalStream(this.local);
    } catch {
      this.ev.onMediaError(
        "دسترسی به دوربین یا میکروفون ممکن نشد. می‌توانید در جلسه بمانید و از گفتگو استفاده کنید.",
      );
    }
    this.setPhase("waiting");
    this.poll();
    void this.signal({ kind: "hello" });
  }

  setMuted(muted: boolean) {
    this.local?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    void this.signal({
      kind: "state",
      muted,
      camera: this.cameraOn(),
    });
  }

  setCamera(on: boolean) {
    this.local?.getVideoTracks().forEach((track) => {
      track.enabled = on;
    });
    void this.signal({
      kind: "state",
      muted: this.mutedOn(),
      camera: on,
    });
  }

  async shareScreen(on: boolean): Promise<boolean> {
    if (!this.local) return false;
    const sender = this.pc
      ?.getSenders()
      .find((item) => item.track?.kind === "video");
    if (on) {
      try {
        const display = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        const track = display.getVideoTracks()[0];
        this.screenTrack = track;
        track.onended = () => void this.shareScreen(false);
        if (sender) await sender.replaceTrack(track);
        else this.pc?.addTrack(track, this.local);
        this.sharing = true;
        this.ev.onLocalStream(
          new MediaStream([track, ...this.local.getAudioTracks()]),
        );
        void this.signal({ kind: "screenshare", sharing: true });
        void talkApi.track({
          eventName: "screen_share_toggled",
          roomId: this.meeting.id,
          properties: {
            action: "start",
            with_audio: display.getAudioTracks().length > 0,
          },
        });
        return true;
      } catch {
        return false;
      }
    }
    this.screenTrack?.stop();
    this.screenTrack = null;
    this.sharing = false;
    if (sender) await sender.replaceTrack(this.cameraTrack);
    this.ev.onLocalStream(this.local);
    void this.signal({ kind: "screenshare", sharing: false });
    void talkApi.track({
      eventName: "screen_share_toggled",
      roomId: this.meeting.id,
      properties: { action: "stop", with_audio: false },
    });
    return true;
  }

  sendReaction(emoji: string) {
    void this.signal({ kind: "reaction", emoji });
  }

  setHandRaised(raised: boolean) {
    void this.signal({ kind: "hand", raised });
  }

  async hangup(endForEveryone: boolean): Promise<void> {
    await this.signal({ kind: "bye" }).catch(() => undefined);
    if (endForEveryone)
      await talkApi.endMeeting(this.meeting.id).catch(() => undefined);
    else await talkApi.leaveMeeting(this.meeting.id).catch(() => undefined);
    this.finish(endForEveryone ? "ended" : "left");
  }

  dispose() {
    if (!this.alive) return;
    this.alive = false;
    if (this.pollTimer) window.clearTimeout(this.pollTimer);
    this.pollTimer = null;
    this.dropPeer();
    this.local?.getTracks().forEach((track) => track.stop());
    this.local = null;
  }

  private cameraOn() {
    const track = this.local?.getVideoTracks()[0];
    return !!track && track.enabled;
  }

  private mutedOn() {
    const track = this.local?.getAudioTracks()[0];
    return !track || !track.enabled;
  }

  private signal(payload: Record<string, unknown>, to?: string | null) {
    return talkApi.sendMeetingSignal(
      this.meeting.id,
      payload,
      to ?? this.peerId,
    );
  }

  private ensurePeer(peerId: string): RTCPeerConnection {
    if (this.pc && this.peerId === peerId) return this.pc;
    this.peerId = peerId;
    const pc = new RTCPeerConnection({
      iceServers: iceServers(),
      bundlePolicy: "max-bundle",
    });
    this.pc = pc;
    this.local?.getTracks().forEach((track) => pc.addTrack(track, this.local!));
    if (!this.local?.getVideoTracks().length) {
      pc.addTransceiver("video", { direction: "sendrecv" });
    }
    if (!this.local?.getAudioTracks().length) {
      pc.addTransceiver("audio", { direction: "sendrecv" });
    }
    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      void this.signal(
        { kind: "ice", candidate: event.candidate.toJSON() },
        peerId,
      ).catch(() => undefined);
    };
    const remote = new MediaStream();
    this.remote = remote;
    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => remote.addTrack(track));
      if (!event.streams[0]) remote.addTrack(event.track);
      this.ev.onRemoteStream(remote);
    };
    const settle = () => {
      const state = pc.connectionState;
      const ice = pc.iceConnectionState;
      if (state === "connected" || ice === "connected" || ice === "completed") {
        this.setPhase("connected");
      }
    };
    pc.onconnectionstatechange = settle;
    pc.oniceconnectionstatechange = settle;
    return pc;
  }

  private async makeOffer(peerId: string) {
    if (this.makingOffer) return;
    this.makingOffer = true;
    try {
      const pc = this.ensurePeer(peerId);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this.signal({ kind: "offer", sdp: offer.sdp ?? "" }, peerId);
    } finally {
      this.makingOffer = false;
    }
  }

  private async handleSignal(from: string, payload: Record<string, unknown>) {
    const kind = String(payload.kind ?? "");
    if (kind === "hello") {
      if (this.myId < from) await this.makeOffer(from).catch(() => undefined);
      return;
    }
    if (kind === "offer") {
      const pc = this.ensurePeer(from);
      await pc.setRemoteDescription({
        type: "offer",
        sdp: String(payload.sdp ?? ""),
      });
      await this.flushIce();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.signal({ kind: "answer", sdp: answer.sdp ?? "" }, from);
      return;
    }
    if (kind === "answer") {
      const pc = this.ensurePeer(from);
      if (pc.signalingState === "have-local-offer") {
        await pc.setRemoteDescription({
          type: "answer",
          sdp: String(payload.sdp ?? ""),
        });
        await this.flushIce();
      }
      return;
    }
    if (kind === "ice" && payload.candidate) {
      const pc = this.ensurePeer(from);
      const candidate = payload.candidate as RTCIceCandidateInit;
      if (pc.remoteDescription) {
        await pc.addIceCandidate(candidate).catch(() => undefined);
      } else {
        this.pendingIce.push(candidate);
      }
      return;
    }
    if (kind === "bye") {
      this.dropPeer();
      this.setPhase("waiting");
      return;
    }
    if (kind === "screenshare") {
      this.ev.onRemoteShare?.(Boolean(payload.sharing));
      return;
    }
    if (kind === "reaction" && typeof payload.emoji === "string") {
      this.ev.onReaction?.(payload.emoji, from);
    }
  }

  private async flushIce() {
    const pc = this.pc;
    if (!pc) return;
    const list = this.pendingIce.splice(0);
    for (const candidate of list) {
      await pc.addIceCandidate(candidate).catch(() => undefined);
    }
  }

  private dropPeer() {
    try {
      this.pc?.close();
    } catch {
      /* ignore */
    }
    this.pc = null;
    this.peerId = null;
    this.pendingIce = [];
    this.remote = null;
    this.ev.onRemoteStream(null);
  }

  private poll() {
    if (this.pollTimer || !this.alive) return;
    const tick = async () => {
      if (!this.alive) return;
      try {
        const data = await talkApi.meetingSignals(this.meeting.id, this.cursor);
        this.meeting = data.meeting;
        this.ev.onMeeting(data.meeting);
        if (data.meeting.status === "ended") return this.finish("ended");
        const peer = data.meeting.participants.find(
          (item) => item.userId !== this.myId && !item.leftAt,
        );
        if (peer && this.myId < peer.userId && !this.pc) {
          await this.makeOffer(peer.userId).catch(() => undefined);
        }
        if (!peer && this.pc) this.dropPeer();
        for (const signal of data.signals) {
          this.cursor = Math.max(this.cursor, signal.id);
          await this.handleSignal(signal.from, signal.payload);
        }
      } catch {
        /* next tick retries */
      }
      if (this.alive) {
        this.pollTimer = window.setTimeout(
          () => void tick(),
          this.phase === "connected" ? 1200 : 800,
        );
      }
    };
    this.pollTimer = window.setTimeout(() => void tick(), 0);
  }

  private setPhase(phase: PilotMeetingPhase, reason?: string) {
    if (this.phase === phase && phase !== "ended") return;
    this.phase = phase;
    this.ev.onPhase(phase, reason);
  }

  private finish(reason: string) {
    if (!this.alive) return;
    this.alive = false;
    if (this.pollTimer) window.clearTimeout(this.pollTimer);
    this.pollTimer = null;
    this.dropPeer();
    this.local?.getTracks().forEach((track) => track.stop());
    this.local = null;
    this.ev.onLocalStream(null);
    this.setPhase("ended", reason);
  }
}
