"use client";

import React, { useId } from "react";
import type { CharacterMood } from "@/lib/v4/character-machine";

const PALETTE = {
  tali: { a: "#FF9A78", b: "#F0644A", c: "#C9442F", d: "#B23A28" },
  mimo: { a: "#4E9AA3", b: "#24697A", c: "#123F4B", d: "#0E3540" },
} as const;

export function AsaCharacter({
  who = "tali",
  mood = "idle",
  size = 110,
  flip = false,
  className = "",
}: {
  who?: "tali" | "mimo";
  mood?: CharacterMood;
  size?: number;
  flip?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const p = PALETTE[who];

  const showBrows =
    mood !== "sorry" && mood !== "happy" && mood !== "celebrate" && mood !== "paused";
  const showBlush = mood === "happy" || mood === "celebrate" || mood === "wave";

  return (
    <svg
      className={`ch ch-${mood} ch-${who} ${className}`}
      data-character={who}
      data-mood={mood}
      width={size}
      height={size}
      viewBox="-10 -10 220 220"
      style={{ overflow: "visible", transform: flip ? "scaleX(-1)" : undefined }}
      aria-label={`${who === "tali" ? "Tali" : "Milo"} (${mood})`}
      role="img"
    >
      <defs>
        <radialGradient id={`grad-${uid}`} cx="35%" cy="28%" r="80%">
          <stop offset="0" stopColor={p.a} />
          <stop offset=".55" stopColor={p.b} />
          <stop offset="1" stopColor={p.c} />
        </radialGradient>
      </defs>
      <ellipse className="sh" cx="100" cy="190" rx="62" ry="8" fill="#000" opacity=".12" />
      <g className="bd">
        <path
          d="M100 22c46 0 74 34 76 82 2 46-14 80-76 80s-78-34-76-80c2-48 30-82 76-82z"
          fill={`url(#grad-${uid})`}
        />
        <ellipse
          cx="52"
          cy="62"
          rx="9"
          ry="6"
          fill={p.a}
          opacity=".8"
          transform="rotate(-35 52 62)"
        />
        <ellipse
          cx="40"
          cy="84"
          rx="6"
          ry="9"
          fill={p.a}
          opacity=".7"
          transform="rotate(20 40 84)"
        />
        {showBrows && (
          <path
            d="M69 80q9-6 18-1M113 79q9-5 18 1"
            stroke={p.d}
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
          />
        )}
        {showBlush && (
          <>
            <ellipse cx="62" cy="116" rx="9" ry="5" fill="#fff" opacity=".25" />
            <ellipse cx="138" cy="116" rx="9" ry="5" fill="#fff" opacity=".25" />
          </>
        )}

        {/* Face per mood */}
        {mood === "idle" && (
          <>
            <ellipse className="eye" cx="78" cy="98" rx="7" ry="9" fill="#14181B" />
            <ellipse className="eye" cx="122" cy="98" rx="7" ry="9" fill="#14181B" />
            <circle cx="80" cy="95" r="2.2" fill="#fff" />
            <circle cx="124" cy="95" r="2.2" fill="#fff" />
            {who === "tali" ? (
              <path d="M88 115h24q0 15-12 15t-12-15z" fill="#3A1414" />
            ) : (
              <path
                d="M90 118q10 9 20 0"
                stroke="#14181B"
                strokeWidth="4"
                fill="none"
                strokeLinecap="round"
              />
            )}
          </>
        )}
        {mood === "happy" && (
          <>
            <path
              d="M70 100q8-12 16 0M114 100q8-12 16 0"
              stroke="#14181B"
              strokeWidth="4.5"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M86 114h28q0 20-14 20t-14-20z" fill="#3A1414" />
            <path d="M93 128q7-6 14 0q-7 6-14 0" fill="#FF8A80" />
          </>
        )}
        {mood === "typing" && (
          <>
            <g className="look">
              <ellipse className="eye" cx="78" cy="102" rx="7" ry="8" fill="#14181B" />
              <ellipse className="eye" cx="122" cy="102" rx="7" ry="8" fill="#14181B" />
              <circle cx="80" cy="100" r="2" fill="#fff" />
              <circle cx="124" cy="100" r="2" fill="#fff" />
            </g>
            <path
              d="M93 122q7 4 14 0"
              stroke="#14181B"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
          </>
        )}
        {mood === "waiting" && (
          <>
            <g className="wander">
              <ellipse className="eye" cx="78" cy="98" rx="7" ry="9" fill="#14181B" />
              <ellipse className="eye" cx="122" cy="98" rx="7" ry="9" fill="#14181B" />
              <circle cx="80" cy="95" r="2.2" fill="#fff" />
              <circle cx="124" cy="95" r="2.2" fill="#fff" />
            </g>
            <path d="M93 120h14" stroke="#14181B" strokeWidth="4" strokeLinecap="round" />
          </>
        )}
        {mood === "listening" && (
          <>
            <ellipse className="eye" cx="78" cy="98" rx="7.5" ry="9.5" fill="#14181B" />
            <ellipse className="eye" cx="122" cy="98" rx="7.5" ry="9.5" fill="#14181B" />
            <circle cx="80" cy="95" r="2.4" fill="#fff" />
            <circle cx="124" cy="95" r="2.4" fill="#fff" />
            <ellipse cx="100" cy="120" rx="5" ry="6" fill="#14181B" />
          </>
        )}
        {mood === "thinking" && (
          <>
            <g transform="translate(4,-5)">
              <ellipse className="eye" cx="78" cy="98" rx="7" ry="9" fill="#14181B" />
              <ellipse className="eye" cx="122" cy="98" rx="7" ry="9" fill="#14181B" />
              <circle cx="81" cy="94" r="2.2" fill="#fff" />
              <circle cx="125" cy="94" r="2.2" fill="#fff" />
            </g>
            <path
              d="M92 121q8-4 16 1"
              stroke="#14181B"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
          </>
        )}
        {mood === "talking" && (
          <>
            <ellipse className="eye" cx="78" cy="98" rx="7" ry="9" fill="#14181B" />
            <ellipse className="eye" cx="122" cy="98" rx="7" ry="9" fill="#14181B" />
            <circle cx="80" cy="95" r="2.2" fill="#fff" />
            <circle cx="124" cy="95" r="2.2" fill="#fff" />
            <ellipse className="mouth" cx="100" cy="121" rx="10" ry="8" fill="#3A1414" />
          </>
        )}
        {mood === "celebrate" && (
          <>
            <path
              d="M70 100q8-12 16 0M114 100q8-12 16 0"
              stroke="#14181B"
              strokeWidth="4.5"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M84 112h32q0 24-16 24t-16-24z" fill="#3A1414" />
            <path d="M92 130q8-7 16 0q-8 6-16 0" fill="#FF8A80" />
          </>
        )}
        {mood === "wave" && (
          <>
            <ellipse className="eye" cx="78" cy="98" rx="7" ry="9" fill="#14181B" />
            <path
              d="M114 99q8-10 16 0"
              stroke="#14181B"
              strokeWidth="4.5"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="80" cy="95" r="2.2" fill="#fff" />
            <path d="M88 116h24q0 15-12 15t-12-15z" fill="#3A1414" />
          </>
        )}
        {mood === "paused" && (
          <>
            <path
              d="M71 100q7 6 14 0M115 100q7 6 14 0"
              stroke="#14181B"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
            <path d="M95 120h10" stroke="#14181B" strokeWidth="4" strokeLinecap="round" />
          </>
        )}
        {mood === "nod" && (
          <>
            <ellipse className="eye" cx="78" cy="98" rx="7" ry="9" fill="#14181B" />
            <ellipse className="eye" cx="122" cy="98" rx="7" ry="9" fill="#14181B" />
            <circle cx="80" cy="95" r="2.2" fill="#fff" />
            <circle cx="124" cy="95" r="2.2" fill="#fff" />
            <path
              d="M88 116q12 12 24 0"
              stroke="#14181B"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
          </>
        )}
        {mood === "sorry" && (
          <>
            <ellipse className="eye" cx="78" cy="100" rx="7" ry="8" fill="#14181B" />
            <ellipse className="eye" cx="122" cy="100" rx="7" ry="8" fill="#14181B" />
            <path
              d="M68 86l16-6M132 86l-16-6"
              stroke="#14181B"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M90 124q10-9 20 0"
              stroke="#14181B"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
          </>
        )}
      </g>

      {/* Extra mood props */}
      {mood === "typing" && (
        <>
          <g className="kb">
            <rect
              x="48"
              y="150"
              width="104"
              height="34"
              rx="10"
              fill="#FFF8F0"
              stroke="#E6D8C8"
              strokeWidth="2"
            />
            <g fill="#D9C8B6">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <rect key={i} x={58 + i * 15} y="158" width="10" height="7" rx="2" />
              ))}
              <rect x="70" y="170" width="60" height="7" rx="2" />
            </g>
          </g>
          <g className="dots">
            <rect
              x="132"
              y="8"
              width="58"
              height="30"
              rx="15"
              fill="#fff"
              stroke="#E6D8C8"
              strokeWidth="2"
            />
            <circle className="d1" cx="148" cy="23" r="4" fill={p.b} />
            <circle className="d2" cx="161" cy="23" r="4" fill={p.b} />
            <circle className="d3" cx="174" cy="23" r="4" fill={p.b} />
          </g>
          <g className="hl">
            <ellipse cx="80" cy="156" rx="11" ry="8" fill={p.b} />
          </g>
          <g className="hr">
            <ellipse cx="120" cy="156" rx="11" ry="8" fill={p.b} />
          </g>
        </>
      )}

      {mood === "waiting" && (
        <g className="clock">
          <circle cx="165" cy="30" r="17" fill="#fff" stroke="#E6D8C8" strokeWidth="2" />
          <path className="hand" d="M165 30V20" stroke={p.c} strokeWidth="3" strokeLinecap="round" />
          <path d="M165 30h7" stroke={p.c} strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {mood === "listening" && (
        <g className="waves" stroke={p.a} strokeWidth="4" fill="none" strokeLinecap="round">
          <path className="w1" d="M186 80q8 15 0 30" />
          <path className="w2" d="M196 70q14 25 0 50" />
        </g>
      )}

      {mood === "thinking" && (
        <g className="dots">
          <circle className="d1" cx="150" cy="34" r="4" fill={p.a} />
          <circle className="d2" cx="163" cy="22" r="6" fill={p.a} />
          <circle className="d3" cx="180" cy="12" r="8" fill={p.a} />
        </g>
      )}

      {mood === "wave" && (
        <g className="wv" stroke={p.a} strokeWidth="5" strokeLinecap="round">
          <path d="M178 40l10-12M186 58l14-4" />
        </g>
      )}

      {mood === "celebrate" && (
        <g className="conf">
          <circle cx="20" cy="30" r="5" fill="#F0644A" />
          <rect x="170" y="20" width="9" height="9" rx="2" fill="#24697A" />
          <circle cx="100" cy="4" r="4" fill="#F2B84B" />
          <rect x="50" y="12" width="8" height="8" rx="2" fill="#4E9AA3" />
          <circle cx="150" cy="8" r="4" fill="#FF9A78" />
        </g>
      )}

      {mood === "paused" && (
        <text
          className="zz"
          x="150"
          y="40"
          fontFamily="Bricolage, sans-serif"
          fontWeight="700"
          fontSize="26"
          fill={p.a}
        >
          z
        </text>
      )}

      {mood === "sorry" && (
        <g className="wv">
          <circle cx="170" cy="34" r="16" fill="#F2B84B" />
          <path d="M170 26v10" stroke="#17282C" strokeWidth="4" strokeLinecap="round" />
          <circle cx="170" cy="42" r="2.3" fill="#17282C" />
        </g>
      )}
    </svg>
  );
}

export function AsaDuo({
  size = 280,
  moodA = "idle",
  moodB = "idle",
  offline = false,
  className = "",
}: {
  size?: number;
  moodA?: CharacterMood;
  moodB?: CharacterMood;
  offline?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  return (
    <div
      className={`duo ${offline ? "off" : ""} ${className}`}
      data-character="duo"
      data-mood={`${moodA}+${moodB}`}
      data-offline={offline ? "true" : "false"}
      style={{ width: size, height: Math.round(size * 0.55) }}
    >
      <svg className="link" viewBox="0 0 400 220" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={`link-${uid}`} x1="0" x2="1">
            <stop offset="0" stopColor="#FF9A78" />
            <stop offset=".5" stopColor="#F7E6D6" />
            <stop offset="1" stopColor="#6FB7BF" />
          </linearGradient>
        </defs>
        <path
          className="loop"
          d="M140 160C180 120 220 200 260 160C220 120 180 200 140 160Z"
          fill="none"
          stroke={`url(#link-${uid})`}
          strokeWidth="10"
          strokeLinecap="round"
          opacity=".9"
        />
        <path
          className="pulse"
          d="M140 160C180 120 220 200 260 160C220 120 180 200 140 160Z"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray="14 300"
        />
      </svg>
      <div className="da">
        <AsaCharacter who="tali" mood={moodA} size={Math.round(size * 0.5)} />
      </div>
      <div className="db">
        <AsaCharacter who="mimo" mood={moodB} size={Math.round(size * 0.5)} flip />
      </div>
    </div>
  );
}
