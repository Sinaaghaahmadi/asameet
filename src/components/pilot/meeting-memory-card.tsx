"use client";

import { useState } from "react";
import { talkApi } from "@/lib/talk/api";
import type { PilotMeetingMemory } from "@/lib/pilot/types";

export function MeetingMemoryCard({
  memory,
  onChange,
}: {
  memory: PilotMeetingMemory;
  onChange?: (next: PilotMeetingMemory) => void;
}) {
  const [lang, setLang] = useState<"fa" | "en">("fa");
  const fa = lang === "fa";
  return (
    <article className="asa-memory" dir={fa ? "rtl" : "ltr"}>
      <header>
        <div>
          <strong>{fa ? "کارت حافظه جلسه" : "Meeting Memory Card"}</strong>
          <p>{fa ? memory.summaryFa : memory.summaryEn}</p>
        </div>
        <div className="asa-lang-toggle">
          <button type="button" data-active={fa} onClick={() => setLang("fa")}>
            FA
          </button>
          <button type="button" data-active={!fa} onClick={() => setLang("en")}>
            EN
          </button>
        </div>
      </header>
      <section>
        <h3>{fa ? "تصمیم‌ها" : "Decisions"}</h3>
        <ul>
          {memory.decisions.map((item, index) => (
            <li key={`${item.title}-${index}`}>{item.title}</li>
          ))}
        </ul>
      </section>
      <section>
        <h3>{fa ? "اقدامات بعدی" : "Action items"}</h3>
        {memory.actionItems.map((item) => (
          <label key={item.id} className="asa-action">
            <input
              type="checkbox"
              checked={item.status === "done"}
              onChange={(event) => {
                void talkApi
                  .completeMemoryAction(
                    memory.meetingId,
                    item.id,
                    event.target.checked,
                  )
                  .then((next) => onChange?.(next));
              }}
            />
            <span data-done={item.status === "done"}>{item.title}</span>
            {item.ownerName && <em>{item.ownerName}</em>}
          </label>
        ))}
      </section>
      {memory.openQuestions.length > 0 && (
        <section>
          <h3>{fa ? "سوالات باز" : "Open questions"}</h3>
          <ul>
            {memory.openQuestions.map((item, index) => (
              <li key={`${item.title}-${index}`}>{item.title}</li>
            ))}
          </ul>
        </section>
      )}
      {memory.whiteboardSnapshot && (
        <img
          src={memory.whiteboardSnapshot}
          alt=""
          className="asa-board-shot"
        />
      )}
    </article>
  );
}
