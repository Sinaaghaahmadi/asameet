"use client";
import { ASA_VERSION } from "@/lib/v4/version";

import { useEffect, useMemo, useState } from "react";
import { talkApi } from "@/lib/talk/api";
import type { User } from "@/lib/types";

const TABS = [
  { id: "pulse", fa: "نمای کلی مدیرعامل", en: "Executive Pulse" },
  { id: "funnel", fa: "قیف جذب و بازاریابی", en: "Acquisition & Funnel" },
  { id: "quality", fa: "کیفیت فنی اتاق جلسه", en: "Meeting Quality" },
  { id: "engagement", fa: "تعامل و نگهداری", en: "Engagement & Cohorts" },
  { id: "ops", fa: "کاربران و عملیات زنده", en: "Live Ops & Users" },
] as const;

function isAdmin(user: User | null) {
  return (
    !!user &&
    (user.role === "admin" ||
      (user.email ?? "").trim().toLowerCase() === "sinaaghaahmadi@gmail.com")
  );
}

function Zero({ label }: { label: string }) {
  return (
    <p className="asa-zero">
      {label}: 0 — No events recorded in this period yet
    </p>
  );
}

export function AdminDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("pulse");
  const [period, setPeriod] = useState("7d");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");

  useEffect(() => {
    void talkApi
      .me()
      .then((me) => setUser(me.user))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!isAdmin(user)) return;
    void talkApi
      .admin(tab, period)
      .then(setData)
      .catch(() => setError("بارگذاری داشبورد انجام نشد."));
  }, [period, tab, user]);

  const kpis = (data?.kpis ?? {}) as Record<string, number>;
  const funnel = (data?.funnel ?? []) as {
    name: string;
    count: number;
    dropOff: number;
  }[];
  const series = (data?.series ?? []) as {
    day: string;
    users: number;
    meetings: number;
  }[];
  const maxSeries = useMemo(
    () =>
      Math.max(1, ...series.map((item) => Math.max(item.users, item.meetings))),
    [series],
  );

  if (!ready) return <div className="asa-admin">در حال بارگذاری…</div>;
  if (!isAdmin(user)) {
    return (
      <div className="asa-admin">
        <div style={{display:"flex",alignItems:"center",gap:"10px"}}><h1>دسترسی محدود</h1><span style={{fontSize:"12px",fontWeight:700,padding:"3px 10px",borderRadius:"999px",background:"#DDEDEE",color:"#123F4B"}} data-testid="admin-version-badge">{ASA_VERSION}</span></div>
        <p>این داشبورد فقط برای مالک پایلوت فعال است.</p>
        <a href="/">بازگشت به فضای کار</a>
      </div>
    );
  }

  return (
    <div className="asa-admin" dir="rtl">
      <header className="asa-admin-top">
        <div>
          <span className="asa-mark">asa</span> <code>Admin</code> <span data-testid="admin-version-badge" style={{fontSize:"11.5px",fontWeight:700,padding:"2px 9px",borderRadius:"999px",background:"#DDEDEE",color:"#123F4B",marginInlineStart:"6px"}}>{ASA_VERSION}</span>
        </div>
        <div className="asa-admin-actions">
          {(["24h", "7d", "30d", "all"] as const).map((item) => (
            <button
              key={item}
              type="button"
              data-active={period === item}
              onClick={() => setPeriod(item)}
            >
              {item}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void talkApi.admin(tab, period).then(setData)}
          >
            Refresh Live Data
          </button>
          <a href={`/api/admin?tab=${tab}&period=${period}&format=csv`}>
            Export CSV
          </a>
          <a href="/">Back to Workspace</a>
        </div>
      </header>
      <nav className="asa-admin-tabs">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-active={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.en} · {item.fa}
          </button>
        ))}
      </nav>
      {error && <p className="pilot-alert pilot-alert-error">{error}</p>}

      {tab === "pulse" && (
        <>
          <div className="asa-kpi-strip">
            <article>
              <span>Total Users</span>
              <strong className="asa-num">{kpis.totalUsers ?? 0}</strong>
            </article>
            <article>
              <span>DAU / WAU / MAU</span>
              <strong className="asa-num">
                {kpis.dau ?? 0} / {kpis.wau ?? 0} / {kpis.mau ?? 0}
              </strong>
            </article>
            <article>
              <span>Live Rooms Now</span>
              <strong className="asa-num">{kpis.liveRooms ?? 0}</strong>
            </article>
            <article>
              <span>Meetings 7d / WADM</span>
              <strong className="asa-num">
                {kpis.meetings7d ?? 0} / {kpis.wadm ?? 0}
              </strong>
            </article>
            <article>
              <span>Stickiness</span>
              <strong className="asa-num">{kpis.stickiness ?? 0}%</strong>
            </article>
          </div>
          {series.every((item) => item.users === 0 && item.meetings === 0) ? (
            <Zero label="Daily activity" />
          ) : (
            <div className="asa-chart">
              {series.map((item) => (
                <div key={item.day} title={item.day}>
                  <span
                    style={{ height: `${(item.users / maxSeries) * 100}%` }}
                  />
                  <i
                    style={{ height: `${(item.meetings / maxSeries) * 100}%` }}
                  />
                </div>
              ))}
            </div>
          )}
          <ul className="asa-feed">
            {(
              (data?.feed as {
                id: string;
                eventName: string;
                createdAt: string;
              }[]) ?? []
            ).map((item) => (
              <li key={item.id}>
                <code>{item.eventName}</code> · {item.createdAt}
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "funnel" && (
        <>
          <div className="asa-funnel">
            {funnel.map((stage) => (
              <article key={stage.name}>
                <strong className="asa-num">{stage.count}</strong>
                <span>{stage.name}</span>
                <em>{stage.dropOff}% drop</em>
              </article>
            ))}
          </div>
          <table className="asa-table">
            <thead>
              <tr>
                <th>utm_source</th>
                <th>Visitors</th>
                <th>Sign-ups</th>
                <th>Activated</th>
              </tr>
            </thead>
            <tbody>
              {(
                (data?.attribution as {
                  utmSource: string;
                  visitors: number;
                  signups: number;
                  activated: number;
                }[]) ?? []
              ).map((row) => (
                <tr key={`${row.utmSource}-${row.visitors}`}>
                  <td>{row.utmSource}</td>
                  <td>{row.visitors}</td>
                  <td>{row.signups}</td>
                  <td>{row.activated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tab === "quality" && data && (
        <div className="asa-kpi-strip">
          <article>
            <span>Join Success</span>
            <strong>{Number(data.joinSuccessRate ?? 0)}%</strong>
          </article>
          <article>
            <span>P50 / P90 ms</span>
            <strong>
              {Number(data.timeToJoinP50 ?? 0)} /{" "}
              {Number(data.timeToJoinP90 ?? 0)}
            </strong>
          </article>
          <article>
            <span>Rejoin Success</span>
            <strong>{Number(data.rejoinSuccessRate ?? 0)}%</strong>
          </article>
          <article>
            <span>Drop Rate</span>
            <strong>{Number(data.dropRate ?? 0)}%</strong>
          </article>
          <article>
            <span>Avg Duration</span>
            <strong>{Number(data.avgDuration ?? 0)}s</strong>
          </article>
        </div>
      )}

      {tab === "engagement" && data && (
        <>
          <div className="asa-kpi-strip">
            <article>
              <span>Messages 7d</span>
              <strong>{Number(data.messages7d ?? 0)}</strong>
            </article>
            <article>
              <span>Channel→Meeting</span>
              <strong>{Number(data.channelToMeeting ?? 0)}%</strong>
            </article>
            <article>
              <span>Continuity</span>
              <strong>{Number(data.meetingContinuity ?? 0)}%</strong>
            </article>
            <article>
              <span>FA share</span>
              <strong>
                {Number(
                  (data.languageSplit as { fa?: number } | undefined)?.fa ?? 0,
                )}
                %
              </strong>
            </article>
          </div>
          <table className="asa-table">
            <thead>
              <tr>
                <th>Week</th>
                <th>Size</th>
                <th>W0</th>
                <th>W1</th>
                <th>W2</th>
                <th>W4</th>
              </tr>
            </thead>
            <tbody>
              {(
                (data.cohorts as {
                  week: string;
                  size: number;
                  w0: number;
                  w1: number;
                  w2: number;
                  w4: number;
                }[]) ?? []
              ).map((row) => (
                <tr key={row.week}>
                  <td>{row.week}</td>
                  <td>{row.size}</td>
                  <td>{row.w0}%</td>
                  <td>{row.w1}%</td>
                  <td>{row.w2}%</td>
                  <td>{row.w4}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tab === "ops" && data && (
        <>
          <form
            className="pilot-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void talkApi
                .adminInvite({ email: inviteEmail })
                .then(() => talkApi.admin("ops", period).then(setData));
            }}
          >
            <input
              className="pilot-input"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="invite email"
            />
            <button className="pilot-cta pilot-cta-inline" type="submit">
              Create Invite
            </button>
          </form>
          <h2>Active Rooms</h2>
          {(
            (data.liveRooms as {
              id: string;
              title: string;
              hostName: string;
              participants: number;
            }[]) ?? []
          ).map((room) => (
            <div key={room.id} className="pilot-msg">
              {room.title} · {room.hostName} · {room.participants}
              <button
                type="button"
                onClick={() =>
                  void talkApi
                    .adminForceEnd(room.id)
                    .then(() => talkApi.admin("ops", period).then(setData))
                }
              >
                Force End
              </button>
            </div>
          ))}
          <h2>Users</h2>
          <table className="asa-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Msgs</th>
                <th>Meetings</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(
                (data.users as {
                  id: string;
                  email: string;
                  role: string;
                  messages: number;
                  meetings: number;
                  status: string;
                }[]) ?? []
              ).map((row) => (
                <tr key={row.id}>
                  <td>{row.email}</td>
                  <td>{row.role}</td>
                  <td>{row.messages}</td>
                  <td>{row.meetings}</td>
                  <td>{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
