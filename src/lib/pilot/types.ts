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
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  linkedChannelId: string | null;
  createdAt: string;
  participantCount: number;
  summaryId: string | null;
}

export interface PilotChannel {
  id: string;
  title: string;
  kind: string;
  slug: string | null;
  createdAt: string;
}

export interface PilotChannelMessage {
  id: string;
  channelId: string;
  senderId: string | null;
  messageType: string;
  body: string;
  summaryId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
