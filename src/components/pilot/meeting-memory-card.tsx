"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { talkApi } from "@/lib/talk/api";
import type { PilotMeetingMemory } from "@/lib/pilot/types";
import { IconCheck, IconSummary } from "@/components/v4/asa-icons";

export function MeetingMemoryCard({
  memory,
  onUpdated,
  onTaskChecked,
}: {
  memory: PilotMeetingMemory;
  onUpdated?: (next: PilotMeetingMemory) => void;
  onTaskChecked?: (done: boolean) => void;
}) {
  const { locale } = useI18n();
  const [lang, setLang] = useState<"fa" | "en">(locale === "en" ? "en" : "fa");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function toggle(actionId: string, done: boolean) {
    setBusyId(actionId);
    try {
      const next = await talkApi.completeMemoryAction(memory.meetingId, actionId, done);
      onUpdated?.(next);
      if (done) {
        onTaskChecked?.(true);
        void talkApi
          .track({
            eventName: "action_item_completed",
            roomId: memory.meetingId,
            properties: { actionId },
          })
          .catch(() => undefined);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <article
      className="asa4-card-enter rounded-[20px] border border-[#EADFD2] bg-[#FFFBF6] p-5 shadow-xs"
      dir={lang === "fa" ? "rtl" : "ltr"}
      data-testid="meeting-memory-card"
    >
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#17282C]">
          <IconSummary size={17} className="text-[#24697A]" />
          <span>{lang === "fa" ? "خلاصهٔ هوشمند جلسه" : "Asa Meeting Summary"}</span>
          {memory.isMock && (
            <span className="rounded-full bg-[#FDF1D6] px-2 py-0.5 text-[10.5px] font-semibold text-[#8A6116]">
              {lang === "fa" ? "دادهٔ نمونه" : "Mock adapter"}
            </span>
          )}
        </div>
        <div className="inline-flex rounded-full border border-[#EADFD2] bg-[#F7EFE6] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setLang("fa")}
            className={`rounded-full px-2.5 py-0.5 ${lang === "fa" ? "bg-[#FFFBF6] text-[#17282C] shadow-xs" : "text-[#6E7A7B]"}`}
          >
            فا
          </button>
          <button
            type="button"
            onClick={() => setLang("en")}
            className={`rounded-full px-2.5 py-0.5 ${lang === "en" ? "bg-[#FFFBF6] text-[#17282C] shadow-xs" : "text-[#6E7A7B]"}`}
          >
            EN
          </button>
        </div>
      </header>

      <p className="mt-3 rounded-2xl bg-[#F7EFE6] px-4 py-3 text-sm leading-relaxed text-[#17282C]">
        {lang === "fa" ? memory.summaryFa : memory.summaryEn}
      </p>

      {memory.decisions.length > 0 && (
        <div className="mt-4">
          <h4 className="text-xs font-bold text-[#6E7A7B]">
            {lang === "fa" ? "تصمیم‌ها" : "Decisions"}
          </h4>
          <ul className="mt-1.5 space-y-1.5 text-sm text-[#17282C]">
            {memory.decisions.map((d, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-[#24697A]" />
                <span>
                  {d.title}
                  {d.ownerName && (
                    <span className="ms-1.5 text-[11px] text-[#6E7A7B]">
                      ({lang === "fa" ? "مسئول" : "Owner"}: {d.ownerName})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(memory.actionItems.length > 0 || memory.decisions.length > 0) && (
        <div className="mt-4">
          <h4 className="text-xs font-bold text-[#6E7A7B]">
            {lang === "fa" ? "کارها" : "Action items"}
          </h4>
          <ul className="mt-2 space-y-2">
            {(memory.actionItems.length > 0
              ? memory.actionItems
              : memory.decisions.map((d, idx) => ({
                  id: `dec-${idx}`,
                  title: d.title,
                  ownerName: d.ownerName ?? null,
                  status: "open",
                }))
            ).map((raw) => {
              const item = raw as typeof raw & {
                dueOrCondition?: string | null;
                dueOrConditionEn?: string | null;
              };
              const done = item.status === "done";
              return (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EADFD2] bg-white px-3 py-2 text-sm transition-colors hover:bg-[#FAF5EE]">
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={done}
                        disabled={busyId === item.id}
                        onChange={(e) => void toggle(item.id, e.target.checked)}
                        className="asa4-task-check"
                        data-testid={`memory-task-${item.id}`}
                      />
                      <span className="flex flex-col">
                        <span className={done ? "text-[#6E7A7B] line-through" : "text-[#17282C]"}>
                          {item.title}
                        </span>
                        {(item.ownerName || item.dueOrCondition) && (
                          <span className="mt-0.5 text-[11px] text-[#6E7A7B]" data-testid="memory-task-meta">
                            {item.ownerName
                              ? `${lang === "fa" ? "مسئول" : "Owner"}: ${item.ownerName}`
                              : ""}
                            {item.ownerName && item.dueOrCondition ? " · " : ""}
                            {lang === "fa"
                              ? item.dueOrCondition ?? ""
                              : item.dueOrConditionEn ?? item.dueOrCondition ?? ""}
                          </span>
                        )}
                      </span>
                    </span>
                    {done && <IconCheck size={15} className="text-[#2FA36B]" />}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {memory.openQuestions.length > 0 && (
        <div className="mt-4 border-t border-[#EADFD2] pt-3">
          <h4 className="text-xs font-bold text-[#6E7A7B]">
            {lang === "fa" ? "سؤال‌های باز" : "Open questions"}
          </h4>
          <ul className="mt-1 space-y-1 text-xs text-[#6E7A7B]">
            {memory.openQuestions.map((q, idx) => (
              <li key={idx}>• {q.title}</li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
