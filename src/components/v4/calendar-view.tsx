"use client";

import { FormEvent, useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { talkApi } from "@/lib/talk/api";
import type { PilotChannel } from "@/lib/pilot/types";
import {
  CalendarAdapterEvent,
  googleCalendarAdapter,
} from "@/lib/v4/adapters";
import { IconCalendar, IconMeet, IconPlus } from "./asa-icons";

export function CalendarView({
  events,
  channels,
  onCreated,
  onStartMeeting,
}: {
  events: CalendarAdapterEvent[];
  channels: PilotChannel[];
  onCreated: (ev: CalendarAdapterEvent) => void;
  onStartMeeting: (title: string, channelId?: string | null) => void;
}) {
  const { locale } = useI18n();
  const isFa = locale === "fa";

  const [showGoogleMock, setShowGoogleMock] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeStr, setTimeStr] = useState("10:30");
  const [duration, setDuration] = useState(30);
  const [channelId, setChannelId] = useState<string>(channels[0]?.id || "");
  const [saving, setSaving] = useState(false);

  const allEvents = useMemo(() => {
    const mocks = showGoogleMock ? googleCalendarAdapter.getMockEvents() : [];
    return [...events, ...mocks].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    );
  }, [events, showGoogleMock]);

  const weekDays = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }).map((_, offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      const key = d.toISOString().slice(0, 10);
      return {
        date: d,
        key,
        isToday: offset === 0,
        label: d.toLocaleDateString(isFa ? "fa-IR" : "en-US", {
          weekday: "short",
          day: "numeric",
          month: "short",
        }),
      };
    });
  }, [isFa]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    setSaving(true);
    try {
      const startsAt = new Date(`${dateStr}T${timeStr}:00`).toISOString();
      const res = await talkApi.createCalendarEvent({
        title: clean,
        startsAt,
        durationMinutes: duration,
        channelId: channelId || null,
      });
      onCreated(res.event);
      setTitle("");
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="asa4-page-enter flex flex-col gap-5" data-testid="calendar-view">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="asa4-display text-2xl text-[#17282C]">
            {isFa ? "تقویم داخلی آسا" : "Asa Calendar"}
          </h1>
          <p className="mt-0.5 text-xs text-[#6E7A7B]">
            {isFa
              ? "جلسه‌های زمان‌بندی‌شده در تقویم آسا ذخیره می‌شوند. Google Calendar در حالت نمایشی است."
              : "Scheduled meetings persist in Asa Calendar. Google Calendar is connected via mock adapter."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#EADFD2] bg-[#FAF5EE] px-3 py-1.5 text-xs font-medium text-[#17282C]">
            <span className="inline-block h-2 w-2 rounded-full bg-[#F2B84B]" />
            <span>Google Calendar (Demo)</span>
            <input
              type="checkbox"
              checked={showGoogleMock}
              onChange={(e) => setShowGoogleMock(e.target.checked)}
              className="accent-[#24697A]"
            />
          </label>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="asa4-btn asa4-btn-teal"
            data-testid="calendar-new-btn"
          >
            <IconPlus size={15} />
            <span>{isFa ? "زمان‌بندی جلسه" : "Schedule meeting"}</span>
          </button>
        </div>
      </header>

      {formOpen && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="asa4-card-enter grid grid-cols-1 gap-3 rounded-2xl border border-[#24697A]/25 bg-[#DDEDEE]/45 p-4 md:grid-cols-5"
          data-testid="calendar-schedule-form"
        >
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isFa ? "عنوان جلسه (مثلاً بررسی طراحی)" : "Meeting title"}
            className="asa4-input md:col-span-2"
            data-testid="calendar-title-input"
            required
          />
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="asa4-input"
            dir="ltr"
          />
          <input
            type="time"
            value={timeStr}
            onChange={(e) => setTimeStr(e.target.value)}
            className="asa4-input"
            dir="ltr"
          />
          <div className="flex items-center gap-2">
            <select
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="asa4-input"
            >
              <option value={15}>15m</option>
              <option value={30}>30m</option>
              <option value={45}>45m</option>
              <option value={60}>60m</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="asa4-btn asa4-btn-teal shrink-0"
              data-testid="calendar-save-btn"
            >
              {saving ? "..." : isFa ? "ثبت" : "Save"}
            </button>
          </div>
          {channels.length > 0 && (
            <div className="md:col-span-5">
              <label className="text-xs text-[#6E7A7B]">
                {isFa ? "اتصال به گفتگو (اختیاری):" : "Link to conversation (optional):"}
                <select
                  value={channelId}
                  onChange={(e) => setChannelId(e.target.value)}
                  className="asa4-input mt-1 max-w-xs"
                >
                  <option value="">{isFa ? "بدون اتصال" : "None"}</option>
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      #{!isFa && c.titleEn ? c.titleEn : c.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </form>
      )}

      {/* 7-day Calendar Grid */}
      <div className="asa4-cal-grid">
        {weekDays.map((day) => {
          const dayEvents = allEvents.filter(
            (ev) => new Date(ev.startsAt).toISOString().slice(0, 10) === day.key,
          );
          return (
            <div key={day.key} className="asa4-cal-day" data-today={day.isToday}>
              <div className="flex items-center justify-between text-xs font-bold text-[#17282C]">
                <span>{day.label}</span>
                {day.isToday && (
                  <span className="rounded-full bg-[#24697A] px-2 py-0.5 text-[10px] text-white">
                    {isFa ? "امروز" : "Today"}
                  </span>
                )}
              </div>
              {dayEvents.length === 0 ? (
                <p className="mt-auto text-[11px] text-[#6E7A7B]/65">
                  {isFa ? "آزاد" : "Open"}
                </p>
              ) : (
                <div className="space-y-2">
                  {dayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="asa4-cal-event"
                      data-source={ev.source}
                      data-testid="calendar-event-item"
                    >
                      <div className="font-bold leading-snug"><bdi>{!isFa && ev.titleEn ? ev.titleEn : ev.title}</bdi></div>
                      <div className="asa4-mono mt-1 text-[11px] text-[#6E7A7B]">
                        {new Date(ev.startsAt).toLocaleTimeString(isFa ? "fa-IR" : "en-US", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · {ev.durationMinutes}m
                      </div>
                      {ev.source === "asa" && (
                        <button
                          type="button"
                          onClick={() => onStartMeeting(ev.title, ev.channelId)}
                          className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#24697A] px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-[#123F4B]"
                        >
                          <IconMeet size={11} />
                          <span>{isFa ? "شروع" : "Start"}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Upcoming list for quick scan */}
      {events.length > 0 && (
        <section className="rounded-2xl border border-[#EADFD2] bg-[#FAF5EE] p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-[#17282C]">
            <IconCalendar size={16} className="text-[#24697A]" />
            <span>{isFa ? "جلسه‌های ثبت‌شده در تقویم آسا" : "Saved in Asa Calendar"}</span>
          </h3>
          <div className="mt-2.5 space-y-2">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded-xl border border-[#EADFD2] bg-[#FFFBF6] px-3.5 py-2.5 text-sm"
              >
                <div>
                  <div className="font-semibold text-[#17282C]"><bdi>{!isFa && ev.titleEn ? ev.titleEn : ev.title}</bdi></div>
                  <div className="text-xs text-[#6E7A7B]">
                    {new Date(ev.startsAt).toLocaleString(isFa ? "fa-IR" : "en-US", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}{" "}
                    · {ev.durationMinutes}m
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onStartMeeting(ev.title, ev.channelId)}
                  className="asa4-btn asa4-btn-teal !px-3 !py-1.5 !text-xs"
                >
                  {isFa ? "شروع جلسه" : "Start"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
