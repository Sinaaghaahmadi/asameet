import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function MicOnIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="9" y="2.5" width="6" height="11" rx="3" />
      <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" />
      <line x1="12" y1="17" x2="12" y2="21.5" />
      <line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
    </Svg>
  );
}

export function MicOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <line x1="2.5" y1="2.5" x2="21.5" y2="21.5" />
      <path d="M9 9v1.5a3 3 0 0 0 5.12 2.12" />
      <path d="M15 9.34V5.5a3 3 0 0 0-5.68-1.33" />
      <path d="M17.5 14.2a6.5 6.5 0 0 1-12-3.7" />
      <line x1="12" y1="17" x2="12" y2="21.5" />
      <line x1="8.5" y1="21.5" x2="15.5" y2="21.5" />
    </Svg>
  );
}

export function CamOnIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="6" width="13.5" height="12" rx="2.5" />
      <path d="M16 10.2l4.6-2.7a.9.9 0 0 1 1.4.76v7.48a.9.9 0 0 1-1.4.76L16 13.8" />
    </Svg>
  );
}

export function CamOffIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <line x1="2.5" y1="2.5" x2="21.5" y2="21.5" />
      <path d="M10.5 6h3a2.5 2.5 0 0 1 2.5 2.5v3" />
      <path d="M16 16a2.5 2.5 0 0 1-2.5 2H5a2.5 2.5 0 0 1-2.5-2.5v-7A2.5 2.5 0 0 1 5 6h.8" />
      <path d="M16 10.2l4.6-2.7a.9.9 0 0 1 1.4.76v7.48" />
    </Svg>
  );
}

export function ScreenShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <line x1="8" y1="20.5" x2="16" y2="20.5" />
      <line x1="12" y1="17" x2="12" y2="20.5" />
      <path d="M12 13.5V8" />
      <path d="M9.2 10.6L12 7.8l2.8 2.8" />
    </Svg>
  );
}

export function WhiteboardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="13.5" rx="2" />
      <path d="M7.5 13.5l2.5-3 2.5 2.2 3.5-4.2" />
      <line x1="8" y1="20.5" x2="10.5" y2="17.5" />
      <line x1="16" y1="20.5" x2="13.5" y2="17.5" />
    </Svg>
  );
}

export function HandRaiseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M18 11V6a1.5 1.5 0 0 0-3 0v4" />
      <path d="M15 9.5V4.5a1.5 1.5 0 0 0-3 0V10" />
      <path d="M12 10V5.5a1.5 1.5 0 0 0-3 0V12" />
      <path d="M9 12v-1a1.5 1.5 0 0 0-3 0v3.5a6.5 6.5 0 0 0 13 0V11a1.5 1.5 0 0 0-3 0" />
    </Svg>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.6L3 20.5l1.4-5.2A8.5 8.5 0 1 1 21 11.5z" />
      <line x1="8.5" y1="10.5" x2="15.5" y2="10.5" />
      <line x1="8.5" y1="14" x2="13" y2="14" />
    </Svg>
  );
}

export function ParticipantsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
      <circle cx="10" cy="7.5" r="3.5" />
      <path d="M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35" />
      <path d="M15.5 4.2a3.5 3.5 0 0 1 0 6.6" />
    </Svg>
  );
}

export function FullscreenEnterIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 9V4h5" />
      <path d="M20 9V4h-5" />
      <path d="M4 15v5h5" />
      <path d="M20 15v5h-5" />
    </Svg>
  );
}

export function FullscreenExitIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 4v5H4" />
      <path d="M15 4v5h5" />
      <path d="M9 20v-5H4" />
      <path d="M15 20v-5h5" />
    </Svg>
  );
}

export function MoreIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="currentColor"
      aria-hidden="true"
      {...props}
    >
      <circle cx="12" cy="5.5" r="1.65" />
      <circle cx="12" cy="12" r="1.65" />
      <circle cx="12" cy="18.5" r="1.65" />
    </svg>
  );
}

export function ChevronUpIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M18 15l-6-6-6 6" />
    </svg>
  );
}

export function PhoneEndIcon(props: IconProps) {
  return (
    <Svg strokeWidth="1.9" {...props}>
      <path d="M3.5 14.5c4.7-4.2 12.3-4.2 17 0" />
      <path d="M3.5 14.5l2.2 2.8a1.5 1.5 0 0 0 2.1.2l2.1-1.6a1.5 1.5 0 0 0 .5-1.5l-.4-1.7" />
      <path d="M20.5 14.5l-2.2 2.8a1.5 1.5 0 0 1-2.1.2l-2.1-1.6a1.5 1.5 0 0 1-.5-1.5l.4-1.7" />
    </Svg>
  );
}
