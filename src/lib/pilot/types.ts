export interface PilotMeetingMeta {
  id: string;
  title: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  participantCount: number;
  linkedChannelId: string | null;
  createdAt: string;
}

export interface PilotSummaryItem {
  id: string;
  title: string;
  ownerName: string | null;
  ownerUserId: string | null;
  dueOrCondition: string | null;
  status: string;
  position: number;
}

export interface PilotMeetingSummary {
  id: string;
  meetingId: string;
  language: string;
  executiveSummary: string;
  isMock: boolean;
  generationLatencyMs: number;
  modelName: string | null;
  transcriptWordCount: number | null;
  createdAt: string;
  meeting: PilotMeetingMeta | null;
  decisions: PilotSummaryItem[];
  openDiscussions: PilotSummaryItem[];
  transfer: {
    transferred: boolean;
    channelId: string | null;
    messageId: string | null;
    transferredBy: string | null;
    transferredAt: string | null;
  };
}

export interface PilotMeetingListItem {
  id: string;
  title: string;
  titleEn?: string | null;
  isTest?: boolean;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  linkedChannelId: string | null;
  createdAt: string;
  participantCount: number;
  summaryId: string | null;
  roomCode: string;
  joinPath: string;
  hostUserId: string;
}

export interface PilotMeetingDetail {
  id: string;
  title: string;
  status: string;
  roomCode: string;
  joinPath: string;
  hostUserId: string;
  hostName: string;
  linkedChannelId: string | null;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  createdAt: string;
  participantCount: number;
  isHost: boolean;
  participants: {
    userId: string;
    displayName: string;
    joinedAt: string;
    leftAt: string | null;
  }[];
}

export interface PilotMeetingSignal {
  id: number;
  from: string;
  payload: Record<string, unknown>;
}

export interface PilotChannel {
  id: string;
  title: string;
  titleEn?: string | null;
  isTest?: boolean;
  lastMessage?: {
    body: string;
    type: string | null;
    senderName: string | null;
    createdAt: string | null;
  } | null;
  kind: string;
  slug: string | null;
  createdAt: string;
}

export interface PilotMeetingMemory {
  id: string;
  meetingId: string;
  channelMessageId: string | null;
  summaryFa: string;
  summaryEn: string;
  decisions: { title: string; ownerName?: string | null }[];
  actionItems: {
    id: string;
    title: string;
    ownerName?: string | null;
    status: string;
  }[];
  openQuestions: { title: string }[];
  whiteboardSnapshot: string | null;
  isMock: boolean;
  createdAt: string;
}

export interface PilotChannelMessage {
  id: string;
  channelId: string;
  senderId: string | null;
  senderName: string | null;
  messageType: string;
  body: string;
  summaryId: string | null;
  meetingId?: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
