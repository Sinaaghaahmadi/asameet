"use client";

import { useI18n } from "@/lib/i18n";
import { MicOffIcon, MicOnIcon, PhoneEndIcon } from "./dock-icons";

export function MeetingPip({
  title,
  muted,
  onMute,
  onReturn,
  onLeave,
}: {
  title: string;
  muted: boolean;
  onMute: () => void;
  onReturn: () => void;
  onLeave: () => void;
}) {
  const { locale } = useI18n();
  const isFa = locale === "fa";

  return (
    <div className="asa4-pip" data-testid="meeting-pip">
      <button
        type="button"
        onClick={onReturn}
        className="flex items-center gap-2.5 text-start text-sm font-semibold text-[#FFFBF6] hover:opacity-90"
        data-testid="pip-return-btn"
      >
        <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-[#2FA36B]" />
        <span className="max-w-[180px] truncate">{title}</span>
        <span className="rounded-full bg-[#FFFBF6]/12 px-2 py-0.5 text-[11px] font-normal">
          {isFa ? "بازگشت" : "Return"}
        </span>
      </button>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="asa4-dock-btn !h-9 !w-9"
          data-muted={muted}
          onClick={onMute}
          aria-label={isFa ? "میکروفون" : "Microphone"}
        >
          {muted ? <MicOffIcon /> : <MicOnIcon />}
        </button>
        <button
          type="button"
          className="asa4-dock-btn !h-9 !w-10"
          data-danger="true"
          onClick={onLeave}
          aria-label={isFa ? "خروج" : "Leave"}
        >
          <PhoneEndIcon />
        </button>
      </div>
    </div>
  );
}
