"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AsaCharacter, AsaDuo } from "@/components/v4/asa-character";
import {
  AsaMark,
  IconAssistant,
  IconCalendar,
  IconChat,
  IconCheck,
  IconGlobe,
  IconLink,
  IconShield,
  IconMeet,
  IconSummary,
  IconTasks,
} from "@/components/v4/asa-icons";
import type { CharacterMood } from "@/lib/v4/character-machine";
import { LANDING, type LLang } from "./landing-copy";
import "./landing.css";

const STORAGE_KEY = "asameet-locale";

/* ---------------------------------------------------------------- helpers */

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Adds data-in="true" once the element scrolls into view (reveal + draw). */
function Reveal({
  children,
  className = "",
  delay = 0,
  as: Tag = "div",
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "section" | "li" | "article";
} & React.HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.dataset.in = "true";
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            el.dataset.in = "true";
            io.disconnect();
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag
      ref={ref as never}
      className={`lp-reveal ${className}`}
      style={{ ["--d" as string]: `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function FeatureIcon({ name, size = 22 }: { name: string; size?: number }) {
  switch (name) {
    case "chat":
      return <IconChat size={size} />;
    case "meet":
      return <IconMeet size={size} />;
    case "summary":
      return <IconSummary size={size} />;
    case "tasks":
      return <IconTasks size={size} />;
    case "calendar":
      return <IconCalendar size={size} />;
    case "globe":
      return <IconGlobe size={size} />;
    case "assistant":
      return <IconAssistant size={size} />;
    case "check":
      return <IconCheck size={size} />;
    case "people":
    case "invite":
      return <IconShield size={size} />;
    case "board":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="13" rx="2.5" />
          <path d="M12 17v3M8 20h8M7 12l3-3 2.5 2.5L16 8" />
        </svg>
      );
    case "link":
      return <IconLink size={size} />;
    case "download":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" />
        </svg>
      );
    default:
      return null;
  }
}

function Arrow({ className = "" }: { className?: string }) {
  return (
    <svg className={`lp-arrow ${className}`} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5m6-6-6 6 6 6" />
    </svg>
  );
}

/* ---------------------------------------------------------- product mocks */

type Demo = (typeof LANDING)[LLang]["demo"];

function Avatar({ name, tone }: { name: string; tone: "coral" | "teal" | "sun" }) {
  return (
    <span className={`lp-av lp-av-${tone}`} aria-hidden="true">
      {name.trim().charAt(0)}
    </span>
  );
}

function ThreadMock({ d, sample, stage }: { d: Demo; sample: string; stage: number }) {
  return (
    <div className="lp-mock lp-thread" data-stage={stage}>
      <div className="lp-mock-head">
        <span className="lp-hash">#</span>
        <strong>{d.thread}</strong>
        <span className="lp-muted">{d.threadSub}</span>
        <span className="lp-sample">{sample}</span>
      </div>
      <div className="lp-mock-body">
        <div className="lp-msg lp-s1">
          <Avatar name={d.m1who} tone="coral" />
          <div>
            <span className="lp-who">{d.m1who}</span>
            <p className="lp-bubble">{d.m1}</p>
          </div>
        </div>
        <div className="lp-msg lp-s1">
          <Avatar name={d.m2who} tone="sun" />
          <div>
            <span className="lp-who">{d.m2who}</span>
            <p className="lp-bubble">{d.m2}</p>
          </div>
        </div>
        <div className="lp-meetcard lp-s2">
          <span className="lp-meetcard-ic">
            <IconMeet size={18} />
          </span>
          <span className="lp-meetcard-t">{d.meetCard}</span>
          <span className="lp-meetcard-b">{d.meetStart}</span>
        </div>
        <div className="lp-typing lp-s2" aria-hidden="true">
          <AsaCharacter who="tali" mood="typing" size={34} />
        </div>
        <div className="lp-summary lp-s4">
          <div className="lp-summary-head">
            <AsaCharacter who="tali" mood="celebrate" size={30} />
            <strong>{d.summaryTitle}</strong>
          </div>
          <p className="lp-summary-lead">{d.summaryLead}</p>
          <div className="lp-summary-sec">
            <span className="lp-lbl">{d.tasks}</span>
            {d.taskItems.map((t, i) => (
              <div className="lp-task" key={t.t}>
                <span className={`lp-tick ${i === 1 ? "on" : ""}`} aria-hidden="true">
                  {i === 1 && <IconCheck size={11} />}
                </span>
                <span className="lp-task-t">{t.t}</span>
                <span className="lp-task-w">{t.who}</span>
                <span className="lp-task-d">{t.due}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="lp-msg lp-s4 lp-after">
          <Avatar name={d.m2who} tone="sun" />
          <div>
            <span className="lp-who">{d.m2who}</span>
            <p className="lp-bubble">{d.nextDay}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function RoomMock({ d, sample }: { d: Demo; sample: string }) {
  return (
    <div className="lp-room">
      <div className="lp-room-head">
        <span className="lp-live">
          <i /> {d.live}
        </span>
        <strong>{d.meetTitle}</strong>
        <span className="lp-sample lp-sample-dark">{sample}</span>
      </div>
      <div className="lp-room-grid">
        {d.roomPeople.map((p, i) => (
          <div className={`lp-tile lp-tile-${i}`} key={p}>
            <span className="lp-tile-av">{p.charAt(0)}</span>
            <span className="lp-tile-name">{p}</span>
          </div>
        ))}
        <div className="lp-tile lp-tile-milo">
          <AsaCharacter who="mimo" mood="typing" size={64} />
          <span className="lp-tile-name lp-tile-milo-name">Milo</span>
          <span className="lp-listen" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
        </div>
      </div>
      <div className="lp-notes">
        <span className="lp-lbl">{d.notes}</span>
        {d.noteItems.map((n) => (
          <p key={n}>{n}</p>
        ))}
        <p className="lp-note-dec">
          <span>{d.decision}</span> {d.decisionItems[0]}
        </p>
      </div>
    </div>
  );
}

function SummaryMock({ d, sample, review = false, draft, approve, keep }: { d: Demo; sample: string; review?: boolean; draft?: string; approve?: string; keep?: string }) {
  return (
    <div className={`lp-mock lp-sumcard ${review ? "lp-review" : ""}`}>
      <div className="lp-mock-head">
        {review ? <span className="lp-draft">{draft}</span> : <strong>{d.summaryTitle}</strong>}
        <span className="lp-sample">{sample}</span>
      </div>
      <div className="lp-sumcard-body">
        {review && <h3 className="lp-review-title">{d.summaryTitle}</h3>}
        <p className="lp-summary-lead">{d.summaryLead}</p>
        <span className="lp-lbl">{d.decisions}</span>
        <ul className="lp-declist">
          {d.decisionItems.map((x) => (
            <li key={x}>
              <span className="lp-dec-dot" aria-hidden="true" />
              {x}
            </li>
          ))}
        </ul>
        <span className="lp-lbl">{d.tasks}</span>
        {d.taskItems.map((t, i) => (
          <div className="lp-task" key={t.t}>
            <span className={`lp-tick ${i === 1 ? "on" : ""}`} aria-hidden="true">
              {i === 1 && <IconCheck size={11} />}
            </span>
            <span className="lp-task-t">{t.t}</span>
            <span className="lp-task-w">{t.who}</span>
            <span className="lp-task-d">{t.due}</span>
          </div>
        ))}
        <span className="lp-lbl">{d.open}</span>
        <p className="lp-open">{d.openItem}</p>
        {review && (
          <div className="lp-review-actions">
            <span className="lp-btn lp-btn-teal lp-btn-sm">
              <IconCheck size={14} /> {approve}
            </span>
            <span className="lp-btn lp-btn-ghost lp-btn-sm">{keep}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ hero stage */

function HeroStage({ d, t }: { d: Demo; t: (typeof LANDING)[LLang]["hero"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty("--px", x.toFixed(3));
        el.style.setProperty("--py", y.toFixed(3));
      });
    };
    const onLeave = () => {
      el.style.setProperty("--px", "0");
      el.style.setProperty("--py", "0");
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  return (
    <div className="lp-stage" ref={ref} aria-hidden="true">
      <div className="lp-orbit lp-orbit-1" />
      <div className="lp-orbit lp-orbit-2" />
      <svg className="lp-stage-thread" viewBox="0 0 600 560" preserveAspectRatio="none">
        <defs>
          <linearGradient id="lp-hero-grad" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#F0644A" />
            <stop offset=".5" stopColor="#F2B84B" />
            <stop offset="1" stopColor="#24697A" />
          </linearGradient>
        </defs>
        <path
          className="lp-draw"
          pathLength={1}
          d="M70 120 C 200 40, 330 200, 250 300 S 120 470, 300 470 S 560 380, 520 250 S 380 120, 470 80"
          fill="none"
          stroke="url(#lp-hero-grad)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          className="lp-travel"
          pathLength={1}
          d="M70 120 C 200 40, 330 200, 250 300 S 120 470, 300 470 S 560 380, 520 250 S 380 120, 470 80"
          fill="none"
          stroke="#fff"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="0.04 0.96"
        />
      </svg>

      <div className="lp-float lp-float-chat lp-depth-2">
        <div className="lp-msg">
          <Avatar name={d.m1who} tone="coral" />
          <div>
            <span className="lp-who">{d.m1who}</span>
            <p className="lp-bubble">{d.m1}</p>
          </div>
        </div>
        <div className="lp-meetcard">
          <span className="lp-meetcard-ic">
            <IconMeet size={16} />
          </span>
          <span className="lp-meetcard-t">{d.meetCard}</span>
          <span className="lp-meetcard-b">{d.meetStart}</span>
        </div>
      </div>

      <div className="lp-float lp-float-sum lp-depth-3">
        <div className="lp-summary-head">
          <AsaCharacter who="tali" mood="happy" size={28} />
          <strong>{d.summaryTitle}</strong>
        </div>
        <div className="lp-task">
          <span className="lp-tick on">
            <IconCheck size={11} />
          </span>
          <span className="lp-task-t">{d.taskItems[1].t}</span>
          <span className="lp-task-w">{d.taskItems[1].who}</span>
        </div>
        <div className="lp-task">
          <span className="lp-tick" />
          <span className="lp-task-t">{d.taskItems[0].t}</span>
          <span className="lp-task-w">{d.taskItems[0].who}</span>
        </div>
      </div>

      <div className="lp-stage-duo lp-depth-1">
        <AsaDuo size={420} moodA="talking" moodB="listening" className="lp-duo" />
      </div>

      <div className="lp-say lp-say-tali lp-depth-3">{t.taliSays}</div>
      <div className="lp-say lp-say-milo lp-depth-3">{t.miloSays}</div>
    </div>
  );
}

/* ---------------------------------------------------------- story scroll */

const STEP_MOODS: { tali: CharacterMood; milo: CharacterMood }[] = [
  { tali: "talking", milo: "idle" },
  { tali: "happy", milo: "wave" },
  { tali: "idle", milo: "typing" },
  { tali: "celebrate", milo: "happy" },
];

function Story({ lang }: { lang: LLang }) {
  const L = LANDING[lang];
  const [active, setActive] = useState(0);
  const stepsRef = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const els = stepsRef.current.filter(Boolean) as HTMLLIElement[];
      let next = 0;
      const line = window.innerHeight * 0.55;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= line) next = i;
      });
      setActive((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [lang]);

  const moods = STEP_MOODS[active];

  return (
    <section id="story" className="lp-section lp-story" aria-labelledby="lp-story-title">
      <div className="lp-wrap">
        <Reveal className="lp-head">
          <span className="lp-kicker">{L.story.kicker}</span>
          <h2 id="lp-story-title" className="lp-h2 asa4-display">
            {L.story.title}
          </h2>
          <p className="lp-lead">{L.story.lead}</p>
        </Reveal>

        <div className="lp-story-grid">
          <div className="lp-story-visual" aria-hidden="true">
            <div className="lp-story-sticky">
              <div className="lp-story-stage" data-step={active}>
                <div className="lp-story-progress" style={{ ["--p" as string]: (active + 1) / 4 }} />
                <div className="lp-story-duo">
                  <AsaCharacter who="tali" mood={moods.tali} size={92} className="lp-story-tali" />
                  <svg className="lp-story-link" viewBox="0 0 200 80">
                    <path d="M10 50 C 60 10, 80 70, 100 40 S 150 10, 190 40" fill="none" stroke="url(#lp-story-grad)" strokeWidth="5" strokeLinecap="round" />
                    <defs>
                      <linearGradient id="lp-story-grad" x1="0" x2="1">
                        <stop offset="0" stopColor="#F0644A" />
                        <stop offset="1" stopColor="#24697A" />
                      </linearGradient>
                    </defs>
                    <circle className="lp-story-spark" r="6" fill="#fff" stroke="#F2B84B" strokeWidth="2">
                      <animateMotion dur="2.4s" repeatCount="indefinite" path="M10 50 C 60 10, 80 70, 100 40 S 150 10, 190 40" />
                    </circle>
                  </svg>
                  <AsaCharacter who="mimo" mood={moods.milo} size={92} flip className="lp-story-milo" />
                </div>
                <div className="lp-story-screens">
                  <div className={`lp-screen ${active === 0 || active === 3 ? "on" : ""}`} data-kind="thread">
                    <ThreadMock d={L.demo} sample={L.hero.sample} stage={active === 3 ? 4 : 1} />
                  </div>
                  <div className={`lp-screen ${active === 1 || active === 2 ? "on" : ""}`} data-kind="room">
                    <RoomMock d={L.demo} sample={L.hero.sample} />
                  </div>
                  <div className={`lp-screen lp-screen-sum ${active === 3 ? "on" : ""}`} data-kind="summary">
                    <SummaryMock d={L.demo} sample={L.hero.sample} />
                  </div>
                </div>
                <ol className="lp-story-dots">
                  {L.story.chapters.map((c, i) => (
                    <li key={c.name} className={i <= active ? "on" : ""}>
                      <span>{c.time}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>

          <ol className="lp-steps">
            {L.story.chapters.map((c, i) => (
              <li
                key={c.name}
                ref={(el) => {
                  stepsRef.current[i] = el;
                }}
                className={`lp-step ${i === active ? "on" : ""}`}
                data-step={i}
              >
                <div className="lp-step-meta">
                  <span className="lp-step-num">{String(i + 1).padStart(2, "0")}</span>
                  <span className="lp-step-time">{c.time}</span>
                  <span className="lp-step-name">{c.name}</span>
                </div>
                <h3 className="lp-h3 asa4-display">{c.title}</h3>
                <p>{c.text}</p>
                <div className="lp-step-mobile" aria-hidden="true">
                  {i === 0 && <ThreadMock d={L.demo} sample={L.hero.sample} stage={1} />}
                  {i === 1 && <RoomMock d={L.demo} sample={L.hero.sample} />}
                  {i === 2 && <RoomMock d={L.demo} sample={L.hero.sample} />}
                  {i === 3 && <SummaryMock d={L.demo} sample={L.hero.sample} />}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- page */

export function LandingPage({ signedIn = false }: { signedIn?: boolean }) {
  const [lang, setLang] = useState<LLang>("fa");
  const [menuOpen, setMenuOpen] = useState(false);
  const L = LANDING[lang];

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("lang");
      const saved = q ?? localStorage.getItem(STORAGE_KEY);
      if (saved === "en") setLang("en");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = L.dir;
    document.title = L.meta.title;
  }, [lang, L]);

  const toggleLang = useCallback(() => {
    setLang((prev) => {
      const next: LLang = prev === "fa" ? "en" : "fa";
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const signinLabel = signedIn ? L.nav.openApp : L.nav.signin;
  const navItems = [
    ["#story", L.nav.story],
    ["#products", L.nav.products],
    ["#assistant", L.nav.assistant],
    ["#pricing", L.nav.pricing],
    ["#faq", L.nav.faq],
  ] as const;

  return (
    <div className="lp" dir={L.dir} lang={lang} data-lang={lang}>
      <a className="lp-skip" href="#main">
        {lang === "fa" ? "رفتن به محتوا" : "Skip to content"}
      </a>
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <a href="#top" className="lp-brand" aria-label="Asa">
            <AsaMark size={30} />
            <span className="asa4-display" dir="ltr">
              asa
            </span>
          </a>
          <nav className="lp-nav-links" aria-label={L.nav.menu}>
            {navItems.map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <div className="lp-nav-actions">
            <button type="button" className="lp-lang" onClick={toggleLang} aria-label={L.nav.langLabel} data-testid="landing-lang">
              <IconGlobe size={15} />
              <span>{L.nav.lang}</span>
            </button>
            <Link href="/talk" prefetch={false} className="lp-btn lp-btn-ink lp-btn-sm" data-testid="landing-signin">
              {signinLabel}
            </Link>
            <button
              type="button"
              className="lp-burger"
              aria-expanded={menuOpen}
              aria-controls="lp-mobile-menu"
              aria-label={L.nav.menu}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span />
              <span />
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav id="lp-mobile-menu" className="lp-mobile-menu" aria-label={L.nav.menu}>
            {navItems.map(([href, label]) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)}>
                {label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main id="main">
        {/* ---------------------------------------------------------- hero */}
        <section id="top" className="lp-hero">
          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy">
              <span className="lp-eyebrow">
                <i className="lp-dot lp-dot-coral" />
                <i className="lp-dot lp-dot-teal" />
                {L.hero.eyebrow}
              </span>
              <h1 className="lp-h1 asa4-display">
                <span className="lp-h1-a">{L.hero.titleA}</span>{" "}
                <span className="lp-h1-b">
                  {L.hero.titleB}
                  <svg className="lp-underline" viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true">
                    <path className="lp-draw" pathLength={1} d="M4 12 C 60 2, 120 18, 170 9 S 260 4, 296 11" fill="none" stroke="#F0644A" strokeWidth="5" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="lp-promise">{L.hero.promise}</p>
              <p className="lp-hero-lead">{L.hero.lead}</p>
              <div className="lp-hero-ctas">
                <Link href="/talk" prefetch={false} className="lp-btn lp-btn-coral" data-testid="landing-hero-cta">
                  {signedIn ? L.nav.openApp : L.hero.ctaPrimary}
                  <Arrow />
                </Link>
                <a href="#story" className="lp-btn lp-btn-ghost">
                  {L.hero.ctaSecondary}
                </a>
              </div>
              <p className="lp-hero-note">{L.hero.note}</p>
            </div>
            <HeroStage d={L.demo} t={L.hero} />
          </div>
        </section>

        {/* --------------------------------------------------------- story */}
        <Story lang={lang} />

        {/* ------------------------------------------------------ products */}
        <section id="products" className="lp-section" aria-labelledby="lp-products-title">
          <div className="lp-wrap">
            <Reveal className="lp-head">
              <span className="lp-kicker">{L.products.kicker}</span>
              <h2 id="lp-products-title" className="lp-h2 asa4-display">
                {L.products.title}
              </h2>
            </Reveal>
            <div className="lp-doors">
              <Reveal as="article" className="lp-door lp-door-talk">
                <div className="lp-door-top">
                  <span className="lp-wordmark" dir="ltr">
                    asa<span>talk</span>
                  </span>
                  <span className="lp-door-role">{L.products.talk.role}</span>
                </div>
                <h3 className="lp-h3 asa4-display">{L.products.talk.title}</h3>
                <p>{L.products.talk.text}</p>
                <ul className="lp-points">
                  {L.products.talk.points.map((p) => (
                    <li key={p}>
                      <IconCheck size={15} /> {p}
                    </li>
                  ))}
                </ul>
                <div className="lp-door-foot">
                  <Link href="/talk" prefetch={false} className="lp-btn lp-btn-coral">
                    {signedIn ? L.nav.openApp : L.products.talk.cta}
                    <Arrow />
                  </Link>
                  <div className="lp-door-char">
                    <AsaCharacter who="tali" mood="happy" size={120} />
                    <span>
                      <strong>{L.products.talk.character}</strong>
                      {L.products.talk.characterDesc}
                    </span>
                  </div>
                </div>
              </Reveal>

              <Reveal as="article" className="lp-door lp-door-meet" delay={120}>
                <div className="lp-door-top">
                  <span className="lp-wordmark lp-wordmark-meet" dir="ltr">
                    asa<span>meet</span>
                  </span>
                  <span className="lp-door-role">{L.products.meet.role}</span>
                </div>
                <h3 className="lp-h3 asa4-display">{L.products.meet.title}</h3>
                <p>{L.products.meet.text}</p>
                <ul className="lp-points">
                  {L.products.meet.points.map((p) => (
                    <li key={p}>
                      <IconCheck size={15} /> {p}
                    </li>
                  ))}
                </ul>
                <div className="lp-door-foot">
                  <Link href="/meet" prefetch={false} className="lp-btn lp-btn-teal">
                    {signedIn ? L.nav.openApp : L.products.meet.cta}
                    <Arrow />
                  </Link>
                  <div className="lp-door-char">
                    <AsaCharacter who="mimo" mood="wave" size={120} />
                    <span>
                      <strong>{L.products.meet.character}</strong>
                      {L.products.meet.characterDesc}
                    </span>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------ features */}
        <section id="features" className="lp-section lp-features" aria-labelledby="lp-features-title">
          <div className="lp-wrap">
            <Reveal className="lp-head">
              <span className="lp-kicker">{L.features.kicker}</span>
              <h2 id="lp-features-title" className="lp-h2 asa4-display">
                {L.features.title}
              </h2>
            </Reveal>
            <ul className="lp-feat-grid">
              {L.features.items.map((f, i) => (
                <Reveal as="li" key={f.title} className={`lp-feat lp-feat-${i}`} delay={(i % 4) * 70}>
                  <span className="lp-feat-ic">
                    <FeatureIcon name={f.icon} />
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ----------------------------------------------------- assistant */}
        <section id="assistant" className="lp-section lp-assistant" aria-labelledby="lp-assistant-title">
          <div className="lp-wrap lp-assist-grid">
            <div>
              <Reveal className="lp-head lp-head-start">
                <span className="lp-kicker lp-kicker-dark">{L.assistant.kicker}</span>
                <h2 id="lp-assistant-title" className="lp-h2 asa4-display">
                  {L.assistant.title}
                </h2>
                <p className="lp-lead">{L.assistant.lead}</p>
              </Reveal>
              <ol className="lp-assist-steps">
                {L.assistant.steps.map((s, i) => (
                  <Reveal as="li" key={s.title} delay={i * 90}>
                    <span className="lp-assist-num">{i + 1}</span>
                    <div>
                      <h3>{s.title}</h3>
                      <p>{s.text}</p>
                    </div>
                  </Reveal>
                ))}
              </ol>
            </div>
            <Reveal className="lp-assist-visual" delay={150}>
              <div className="lp-assist-milo" aria-hidden="true">
                <AsaCharacter who="mimo" mood="nod" size={130} />
              </div>
              <SummaryMock d={L.demo} sample={L.hero.sample} review draft={L.assistant.draft} approve={L.assistant.approve} keep={L.assistant.keep} />
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------ calendar */}
        <section id="calendar" className="lp-section" aria-labelledby="lp-calendar-title">
          <div className="lp-wrap lp-cal-grid">
            <Reveal className="lp-head lp-head-start">
              <span className="lp-kicker">{L.calendar.kicker}</span>
              <h2 id="lp-calendar-title" className="lp-h2 asa4-display">
                {L.calendar.title}
              </h2>
              <p className="lp-lead">{L.calendar.text}</p>
            </Reveal>
            <Reveal className="lp-cal" delay={120} aria-hidden="true">
              <div className="lp-cal-head">
                <strong>{L.calendar.today}</strong>
                <div className="lp-seg">
                  {L.calendar.views.map((v, i) => (
                    <span key={v} className={i === 1 ? "on" : ""}>
                      {v}
                    </span>
                  ))}
                </div>
                <span className="lp-sample">{L.hero.sample}</span>
              </div>
              <div className="lp-cal-week">
                {L.demo.days.map((day, i) => (
                  <div key={day} className={`lp-cal-col ${i === 2 ? "today" : ""}`}>
                    <span className="lp-cal-day">{day}</span>
                    <div className="lp-cal-slots">
                      {i === 0 && <span className="lp-ev lp-ev-coral" style={{ top: "12%" }}>{L.demo.calEvents[0].t}<small>{L.demo.calEvents[0].time}</small></span>}
                      {i === 2 && <span className="lp-ev lp-ev-teal" style={{ top: "46%" }}>{L.demo.calEvents[1].t}<small>{L.demo.calEvents[1].time}</small></span>}
                      {i === 3 && <span className="lp-ev lp-ev-sun" style={{ top: "64%" }}>{L.demo.calEvents[2].t}<small>{L.demo.calEvents[2].time}</small></span>}
                      {i === 4 && <span className="lp-ev lp-ev-coral" style={{ top: "24%" }}>{L.demo.calEvents[0].t}<small>{L.demo.calEvents[0].time}</small></span>}
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------ security */}
        <section id="security" className="lp-section lp-security" aria-labelledby="lp-security-title">
          <div className="lp-wrap">
            <Reveal className="lp-head">
              <span className="lp-kicker">{L.security.kicker}</span>
              <h2 id="lp-security-title" className="lp-h2 asa4-display">
                {L.security.title}
              </h2>
            </Reveal>
            <ul className="lp-sec-grid">
              {L.security.items.map((s, i) => (
                <Reveal as="li" key={s.title} className="lp-sec" delay={i * 80}>
                  <span className="lp-feat-ic">
                    <FeatureIcon name={s.icon} />
                  </span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ------------------------------------------------------- pricing */}
        <section id="pricing" className="lp-section" aria-labelledby="lp-pricing-title">
          <div className="lp-wrap">
            <Reveal className="lp-pilot">
              <div className="lp-pilot-copy">
                <span className="lp-kicker">{L.pricing.kicker}</span>
                <h2 id="lp-pricing-title" className="lp-h2 asa4-display">
                  {L.pricing.title}
                </h2>
                <p className="lp-lead">{L.pricing.text}</p>
                <span className="lp-badge">{L.pricing.badge}</span>
                <div>
                  <Link href="/talk" prefetch={false} className="lp-btn lp-btn-ink">
                    {signedIn ? L.nav.openApp : L.pricing.cta}
                    <Arrow />
                  </Link>
                </div>
              </div>
              <div className="lp-pilot-art" aria-hidden="true">
                <AsaDuo size={340} moodA="waiting" moodB="waiting" />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------------- install */}
        <section id="install" className="lp-section lp-install" aria-labelledby="lp-install-title">
          <div className="lp-wrap">
            <Reveal className="lp-head">
              <span className="lp-kicker">{L.install.kicker}</span>
              <h2 id="lp-install-title" className="lp-h2 asa4-display">
                {L.install.title}
              </h2>
              <p className="lp-lead">{L.install.text}</p>
            </Reveal>
            <ol className="lp-install-grid">
              {L.install.platforms.map((p, i) => (
                <Reveal as="li" key={p.title} className="lp-install-card" delay={i * 80}>
                  <span className="lp-step-num">{String(i + 1).padStart(2, "0")}</span>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ----------------------------------------------------------- faq */}
        <section id="faq" className="lp-section" aria-labelledby="lp-faq-title">
          <div className="lp-wrap lp-faq-wrap">
            <Reveal className="lp-head">
              <span className="lp-kicker">{L.faq.kicker}</span>
              <h2 id="lp-faq-title" className="lp-h2 asa4-display">
                {L.faq.title}
              </h2>
            </Reveal>
            <div className="lp-faq">
              {L.faq.items.map((f) => (
                <details key={f.q} className="lp-faq-item">
                  <summary>
                    <span>{f.q}</span>
                    <span className="lp-faq-plus" aria-hidden="true" />
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------- cta */}
        <section className="lp-section lp-cta" aria-labelledby="lp-cta-title">
          <div className="lp-wrap">
            <Reveal className="lp-cta-box">
              <div className="lp-cta-duo" aria-hidden="true">
                <AsaDuo size={300} moodA="celebrate" moodB="happy" />
              </div>
              <h2 id="lp-cta-title" className="lp-h2 asa4-display">
                {L.cta.title}
              </h2>
              <p className="lp-lead">{L.cta.text}</p>
              <Link href="/talk" prefetch={false} className="lp-btn lp-btn-coral">
                {signedIn ? L.nav.openApp : L.cta.button}
                <Arrow />
              </Link>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="lp-footer" id="about">
        <div className="lp-wrap lp-footer-grid">
          <div>
            <a href="#top" className="lp-brand">
              <AsaMark size={30} />
              <span className="asa4-display" dir="ltr">
                asa
              </span>
            </a>
            <p className="lp-footer-tag asa4-display">{L.footer.tagline}</p>
            <p className="lp-muted">{L.footer.about}</p>
          </div>
          <nav aria-label={L.footer.product}>
            <strong>{L.footer.product}</strong>
            <a href="#features">{L.footer.links.features}</a>
            <a href="#pricing">{L.footer.links.pricing}</a>
            <a href="#faq">{L.footer.links.faq}</a>
            <a href="#install">{L.footer.links.install}</a>
          </nav>
          <div id="contact">
            <strong>{L.footer.links.contact}</strong>
            <p className="lp-muted">{L.footer.contact}</p>
          </div>
        </div>
        <div className="lp-wrap lp-footer-bottom">
          <span>{L.footer.rights}</span>
          <button type="button" className="lp-lang" onClick={toggleLang} aria-label={L.nav.langLabel}>
            <IconGlobe size={15} />
            <span>{L.nav.lang}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
