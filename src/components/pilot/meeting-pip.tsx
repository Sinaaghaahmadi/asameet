"use client";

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
  return (
    <div className="asa-pip">
      <button type="button" className="asa-pip-main" onClick={onReturn}>
        <span className="asa-live-dot" />
        <strong>{title}</strong>
      </button>
      <div className="asa-pip-bar">
        <button
          type="button"
          className="asa-dock-btn"
          data-muted={muted}
          onClick={onMute}
          aria-label="میکروفون"
        >
          {muted ? <MicOffIcon /> : <MicOnIcon />}
        </button>
        <button
          type="button"
          className="asa-dock-btn asa-dock-end"
          onClick={onLeave}
          aria-label="خروج"
        >
          <PhoneEndIcon />
        </button>
      </div>
    </div>
  );
}
