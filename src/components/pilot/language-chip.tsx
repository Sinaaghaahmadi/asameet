"use client";

import { useEffect, useRef, useState } from "react";
import { LOCALES, useLocale, type Locale } from "@/lib/i18n";

export function LanguageChip() {
  const { locale, setLocale } = useLocale();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = LOCALES.find((item) => item.code === locale) ?? LOCALES[0];

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  function choose(code: Locale) {
    setLocale(code);
    setOpen(false);
  }

  return (
    <div className="pilot-lang" ref={rootRef}>
      <button
        type="button"
        className="pilot-lang-chip"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {current.flag} {current.label} ▾
      </button>
      {open && (
        <div className="pilot-lang-menu" role="listbox">
          {LOCALES.map((item) => (
            <button
              key={item.code}
              type="button"
              role="option"
              aria-selected={item.code === locale}
              data-active={item.code === locale}
              onClick={() => choose(item.code)}
            >
              <span>{item.flag}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
