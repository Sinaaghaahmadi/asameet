"use client";

/**
 * Typed client for the Asatalk API surface. Every call goes through the
 * same-origin /api routes; the session is the httpOnly cookie.
 */
import { apiFetch } from "@/lib/client-api";
import type {
  Call,
  Chat,
  ChatPreview,
  DeviceSession,
  Message,
  MessageMeta,
  MessageType,
  User,
} from "@/lib/types";

export class TalkApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    public publicMessage?: string,
  ) {
    super(publicMessage ?? code);
  }
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    message?: string;
  };
  if (!res.ok)
    throw new TalkApiError(
      data.error ?? "server_error",
      res.status,
      data.message,
    );
  return data;
}

const post = <T>(path: string, body?: unknown, method = "POST") =>
  json<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export interface TalkSettings {
  theme?: "light" | "dark" | "system";
  accent?: string;
  wallpaper?: string;
  bubbleRadius?: number;
  fontSize?: number;
  animations?: boolean;
  sendOnEnter?: boolean;
  notifSound?: boolean;
  notifPreview?: boolean;
  notifPrivate?: boolean;
  notifGroups?: boolean;
  notifChannels?: boolean;
  inAppSounds?: boolean;
  lastSeen?: "everybody" | "contacts" | "nobody";
  profilePhoto?: "everybody" | "contacts" | "nobody";
  callsPrivacy?: "everybody" | "contacts" | "nobody";
  forwards?: "everybody" | "contacts" | "nobody";
  groupsPrivacy?: "everybody" | "contacts" | "nobody";
  blocked?: string[];
  pinLock?: string;
  chatThemes?: Record<string, { accent?: string; wallpaper?: string }>;
  onboarded?: boolean;
  autoDownloadPhotos?: boolean;
  autoDownloadVideos?: boolean;
  autoDownloadFiles?: boolean;
  saveToGallery?: boolean;
  folders?: { id: string; name: string; emoji: string; chatIds: string[] }[];
  [key: string]: unknown;
}

export const talkApi = {
  me: () => json<{ user: User | null; settings: TalkSettings }>("/api/auth"),
  login: (username: string, password: string) =>
    post<{ user: User }>("/api/auth", { username, password }),
  signup: (username: string, password: string, displayName: string) =>
    post<{ user: User }>("/api/auth", {
      mode: "signup",
      username,
      password,
      displayName,
    }),
  otpRequest: (identifier: string) =>
    post<{
      kind: "phone" | "email";
      known: boolean;
      demoCode?: string;
      ttl: number;
    }>("/api/auth/otp", { identifier }),
  otpVerify: (identifier: string, code: string, displayName?: string) =>
    post<{ user: User; isNew: boolean }>("/api/auth/otp", {
      identifier,
      code,
      displayName,
    }),
  logoutCurrent: () =>
    post<{ user: User | null }>("/api/auth?keep=1", undefined, "DELETE"),
  logoutAll: () =>
    post<{ user: User | null }>("/api/auth", undefined, "DELETE"),
  accounts: () =>
    json<{ accounts: { user: User; current: boolean }[] }>(
      "/api/auth/accounts",
    ),
  switchAccount: (userId: string) =>
    post<{ user: User; settings: TalkSettings }>("/api/auth/switch", {
      userId,
    }),
  changePassword: (current: string, next: string) =>
    post<object>("/api/auth/password", { current, next }),
  sessions: () => json<{ sessions: DeviceSession[] }>("/api/auth/sessions"),
  terminateSession: (id?: string) =>
    post<object>(
      `/api/auth/sessions${id ? `?id=${encodeURIComponent(id)}` : ""}`,
      undefined,
      "DELETE",
    ),

  updateProfile: (body: {
    displayName?: string;
    username?: string;
    bio?: string;
    avatar?: string;
    clearAvatar?: boolean;
    note?: string;
    clearNote?: boolean;
  }) => post<{ user: User }>("/api/profile", body, "PATCH"),
  updateSettings: (patch: TalkSettings) =>
    post<{ settings: TalkSettings }>("/api/settings", patch, "PATCH"),

  users: () => json<{ users: User[] }>("/api/users"),
  chats: () => json<{ chats: Chat[] }>("/api/chats"),
  createChat: (body: {
    type: Chat["type"];
    name?: string;
    memberIds: string[];
    description?: string;
    avatar?: string;
  }) => post<{ chat: Chat }>("/api/chats", body),
  savedChat: () => post<{ chat: Chat }>("/api/chats/saved"),
  updateChat: (
    id: string,
    body: {
      name?: string;
      description?: string;
      username?: string;
      avatar?: string;
      clearAvatar?: boolean;
      resetInvite?: boolean;
    },
  ) => post<{ chat: Chat }>(`/api/chats/${id}`, body, "PATCH"),
  deleteChat: (id: string) =>
    post<object>(`/api/chats/${id}`, undefined, "DELETE"),
  chatMembers: (
    id: string,
    action: "add" | "remove" | "promote" | "demote" | "leave" | "delete",
    userId?: string,
  ) => post<{ chat?: Chat }>(`/api/chats/${id}/members`, { action, userId }),
  chatPrefs: (
    id: string,
    prefs: { pinned?: boolean; muted?: boolean; archived?: boolean },
  ) => post<object>(`/api/chats/${id}/prefs`, prefs),
  typing: (id: string) => post<object>(`/api/chats/${id}/typing`),
  join: (ref: string) => post<{ chat: Chat }>("/api/chats/join", { ref }),
  previewJoin: (ref: string) =>
    post<{ preview: ChatPreview }>("/api/chats/join", { ref, preview: true }),

  messages: (chatId: string) =>
    json<{ messages: Message[] }>(`/api/chats/${chatId}/messages`),
  send: (
    chatId: string,
    body: {
      content: string;
      type?: MessageType;
      replyToId?: string | null;
      mediaId?: string | null;
      meta?: MessageMeta;
    },
  ) => post<{ message: Message }>(`/api/chats/${chatId}/messages`, body),
  messageAction: (
    chatId: string,
    body: {
      messageId: string;
      action:
        | "pin"
        | "unpin"
        | "read"
        | "react"
        | "edit"
        | "delete"
        | "forward"
        | "vote";
      emoji?: string;
      text?: string;
      targetChatId?: string;
    },
  ) =>
    post<{ message?: Message }>(`/api/chats/${chatId}/messages`, body, "PATCH"),
  markRead: (chatId: string) => post<object>(`/api/chats/${chatId}/read`),
  search: (q: string, chatId?: string) =>
    json<{ messages: Message[] }>(
      `/api/search?q=${encodeURIComponent(q)}${chatId ? `&chatId=${chatId}` : ""}`,
    ),

  uploadMedia: (chatId: string, mime: string, base64: string) =>
    post<{ id: string }>("/api/media", { chatId, mime, data: base64 }),

  calls: () => json<{ calls: Call[] }>("/api/calls"),
  startCall: (peerId: string, type: "audio" | "video", title?: string) =>
    post<{ call: Call }>("/api/calls", { peerId, type, title }),
  /** Start the chat's group call, or join the one already running. */
  startGroupCall: (chatId: string, type: "audio" | "video", title?: string) =>
    post<{ call: Call }>("/api/calls", { chatId, type, title }),
  endCall: (callId: string, duration: number) =>
    post<{ call: Call }>("/api/calls", { callId, duration }, "PATCH"),
  leaveCall: (callId: string) =>
    post<{ call: Call }>(`/api/calls/${callId}`, { action: "leave" }),
  answerCall: (callId: string, action: "accept" | "decline") =>
    post<{ call: Call }>(`/api/calls/${callId}`, { action }),
  /** Heartbeat the roster and publish my mute / camera state. */
  callPresence: (
    callId: string,
    state: { muted?: boolean; camera?: boolean },
  ) => post<object>(`/api/calls/${callId}`, { action: "presence", ...state }),
  /** `to` addresses one peer of a mesh call; omit it for the 1:1 path. */
  signal: (callId: string, payload: unknown, to?: string | null) =>
    post<object>(`/api/calls/${callId}`, { action: "signal", payload, to }),
  pollCall: (callId: string, after: number) =>
    json<{
      call: Call;
      signals: { id: number; from: string; payload: SignalPayload }[];
    }>(`/api/calls/${callId}?after=${after}`),
  incomingCall: () => json<{ call: Call | null }>("/api/calls/incoming"),

  /** Sign-in by QR: the signed-out device creates a ticket and polls it. */
  qrCreate: () =>
    post<{ code: string; ttl: number }>("/api/auth/qr", {
      action: "create",
    }),
  qrPoll: (code: string) =>
    post<{
      status: "pending" | "approved" | "rejected" | "expired";
      user?: User;
    }>("/api/auth/qr", { action: "poll", code }),
  /** …and the signed-in device inspects and approves it. */
  qrPeek: (code: string) =>
    post<{ userAgent: string; createdAt: string }>("/api/auth/qr", {
      action: "peek",
      code,
    }),
  qrApprove: (code: string, approve: boolean) =>
    post<{ status: string }>("/api/auth/qr", {
      action: approve ? "approve" : "reject",
      code,
    }),

  /** Renew ("online") or release ("offline") the presence lease. */
  presence: (state: "online" | "offline") =>
    post<object>(`/api/presence?state=${state}`),

  pushKey: () => json<{ key: string | null }>("/api/push"),
  pushSubscribe: (sub: PushSubscriptionJSON) => post<object>("/api/push", sub),
  pushUnsubscribe: (endpoint: string) =>
    post<object>("/api/push", { endpoint }, "DELETE"),

  emailRequest: (email: string) =>
    post<{
      ok: true;
      email: string;
      ttl: number;
      previewOtp?: string;
      previewMagicLink?: string;
    }>("/api/auth/email/request", { email }),
  emailVerify: (email: string, code: string, deviceType?: string) =>
    post<{ user: User; isNew: boolean }>("/api/auth/email/verify", {
      email,
      code,
      deviceType,
    }),
  meetings: () =>
    json<{ meetings: import("@/lib/pilot/types").PilotMeetingListItem[] }>(
      "/api/meetings",
    ),
  createMeeting: (title?: string, channelId?: string) =>
    post<{ meeting: import("@/lib/pilot/types").PilotMeetingDetail }>(
      "/api/meetings",
      { ...(title ? { title } : {}), ...(channelId ? { channelId } : {}) },
    ),
  meeting: (meetingId: string) =>
    json<{ meeting: import("@/lib/pilot/types").PilotMeetingDetail }>(
      `/api/meetings/${meetingId}`,
    ),
  joinMeeting: (body: {
    meetingId?: string;
    roomCode?: string;
    rejoin?: boolean;
    trigger?: string;
    micOn?: boolean;
    camOn?: boolean;
  }) =>
    post<{ meeting: import("@/lib/pilot/types").PilotMeetingDetail }>(
      "/api/meetings/join",
      body,
    ),
  endMeeting: (meetingId: string) =>
    post<{
      meeting: import("@/lib/pilot/types").PilotMeetingDetail;
      summary: import("@/lib/pilot/types").PilotMeetingSummary;
    }>(`/api/meetings/${meetingId}/end`),
  leaveMeeting: (meetingId: string) =>
    post<{ meeting: import("@/lib/pilot/types").PilotMeetingDetail }>(
      `/api/meetings/${meetingId}/leave`,
    ),
  meetingSignals: (meetingId: string, after: number) =>
    json<{
      meeting: import("@/lib/pilot/types").PilotMeetingDetail;
      signals: import("@/lib/pilot/types").PilotMeetingSignal[];
    }>(`/api/meetings/${meetingId}/signals?after=${after}`),
  sendMeetingSignal: (
    meetingId: string,
    payload: Record<string, unknown>,
    to?: string | null,
  ) =>
    post<{ ok: true; id: number }>(`/api/meetings/${meetingId}/signals`, {
      payload,
      to: to ?? null,
    }),
  meetingMessages: (meetingId: string) =>
    json<{
      channel?: { id: string; title: string; kind: string };
      messages: import("@/lib/pilot/types").PilotChannelMessage[];
    }>(`/api/meetings/${meetingId}/messages`),
  sendMeetingMessage: (meetingId: string, body: string) =>
    post<{ message: import("@/lib/pilot/types").PilotChannelMessage }>(
      `/api/meetings/${meetingId}/messages`,
      { body },
    ),
  meetingSummary: (meetingId: string) =>
    json<import("@/lib/pilot/types").PilotMeetingSummary>(
      `/api/meetings/${meetingId}/summary`,
    ),
  transferSummary: (meetingId: string, channelId?: string) =>
    post<import("@/lib/pilot/types").PilotMeetingSummary>(
      `/api/meetings/${meetingId}/transfer`,
      channelId ? { channelId } : {},
    ),
  reportMeetingIssue: (meetingId: string, note: string) =>
    post<{ ok: true }>(`/api/meetings/${meetingId}/report`, { note }),
  channels: () =>
    json<{ channels: import("@/lib/pilot/types").PilotChannel[] }>(
      "/api/channels",
    ),
  createChannel: (title: string) =>
    post<{ channel: import("@/lib/pilot/types").PilotChannel }>(
      "/api/channels",
      { title },
    ),
  channelMessages: (channelId: string) =>
    json<{
      channel: { id: string; title: string; kind: string };
      messages: import("@/lib/pilot/types").PilotChannelMessage[];
    }>(`/api/channels/${channelId}/messages`),
  sendChannelMessage: (channelId: string, body: string) =>
    post<{ message: import("@/lib/pilot/types").PilotChannelMessage }>(
      `/api/channels/${channelId}/messages`,
      { body },
    ),
  meetingByCode: (code: string) =>
    json<{ meeting: import("@/lib/pilot/types").PilotMeetingDetail }>(
      `/api/meetings/code/${encodeURIComponent(code)}`,
    ),
  whiteboardOps: (meetingId: string, after: number) =>
    json<{
      ops: { id: number; userId: string; op: Record<string, unknown> }[];
    }>(`/api/meetings/${meetingId}/whiteboard?after=${after}`),
  sendWhiteboardOp: (
    meetingId: string,
    op: Record<string, unknown>,
    snapshot?: string,
  ) =>
    post<{ ok: true; id?: number }>(`/api/meetings/${meetingId}/whiteboard`, {
      op,
      snapshot,
    }),
  meetingMemory: (meetingId: string) =>
    json<import("@/lib/pilot/types").PilotMeetingMemory>(
      `/api/meetings/${meetingId}/memory`,
    ),
  completeMemoryAction: (meetingId: string, actionId: string, done: boolean) =>
    post<import("@/lib/pilot/types").PilotMeetingMemory>(
      `/api/meetings/${meetingId}/memory`,
      { actionId, done },
    ),
  meetingHeartbeat: (meetingId: string) =>
    post<{ ok: true }>(`/api/meetings/${meetingId}/heartbeat`),
  track: (body: Record<string, unknown>) =>
    post<{ ok: true }>("/api/analytics", body),
  admin: (tab: string, period: string) =>
    json<Record<string, unknown>>(
      `/api/admin?tab=${encodeURIComponent(tab)}&period=${encodeURIComponent(period)}`,
    ),
  adminInvite: (body: Record<string, unknown>) =>
    post<Record<string, unknown>>("/api/admin/invites", body),
  calendarEvents: () =>
    json<{ events: import("@/lib/v4/adapters").CalendarAdapterEvent[] }>(
      "/api/calendar",
    ),
  createCalendarEvent: (body: {
    title: string;
    startsAt: string;
    durationMinutes?: number;
    channelId?: string | null;
    notes?: string | null;
  }) =>
    post<{ event: import("@/lib/v4/adapters").CalendarAdapterEvent }>(
      "/api/calendar",
      body,
    ),
  adminForceEnd: (meetingId: string) =>
    post<Record<string, unknown>>(`/api/admin/rooms/${meetingId}/end`),
};

export type SignalPayload =
  | { kind: "offer"; sdp: string }
  | { kind: "answer"; sdp: string }
  | { kind: "ice"; candidate: RTCIceCandidateInit }
  | { kind: "state"; muted?: boolean; camera?: boolean; screen?: boolean }
  | { kind: "restart" }
  | { kind: "bye" };

export function mediaUrl(mediaId: string): string {
  return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/media/${mediaId}`;
}
