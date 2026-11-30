import { useEffect, useMemo, useState } from "react";
import { dateKey, daysInMonth } from "../lib/dates.js";
import { MAIN } from "../lib/prayer.js";
import { dayStats, streak, isoWeek, dayOfYear, fmtMoney, fmtMins, weekOf } from "../lib/week.js";
import { dayReminders } from "../lib/reminders.js";

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id;
    const tick = () => {
      setNow(new Date());
      id = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    id = setTimeout(tick, 1000 - (Date.now() % 1000));
    return () => clearTimeout(id);
  }, []);
  return now;
}

const pad = (n) => String(n).padStart(2, "0");

export default function TodayPanel({ state, balance, onOpenToday, onOpenCalendar, muslim = true, tools = null, corner = null }) {
  const now = useNow();
  const key = dateKey(now);
  const s = useMemo(() => dayStats(state, key), [state, key]);
  const run = useMemo(() => streak(state, key), [state, key]);
  const prayed = useMemo(() => MAIN.filter((id) => state.salah?.[key]?.[id]).length, [state, key]);
  const salahPct = Math.round((prayed / MAIN.length) * 100);
  const yearDays = new Date(now.getFullYear(), 1, 29).getDate() === 29 ? 366 : 365;
  const leftInMonth = daysInMonth(now.getFullYear(), now.getMonth()) - now.getDate();
  const todayRem = useMemo(() => dayReminders(state.reminders, key), [state.reminders, key]);
  // this week so far (Monday up to today): every habit tick against every habit there was to do
  const week = useMemo(() => {
    let done = 0;
    let total = 0;
    for (const d of weekOf(key)) {
      const k = dateKey(d);
      if (k > key) break;
      const ds = dayStats(state, k);
      done += ds.done;
      total += ds.total;
    }
    return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
  }, [state, key]);

  return (
    <section className="tp" aria-label="Today">
      {corner /* Settings gear: top-right corner of the card */}
      <div className="tp-clock">
        {tools && <div className="tp-tools">{tools}</div>}
        <div className="tp-time">
          {pad(now.getHours())}:{pad(now.getMinutes())}
          <small>{pad(now.getSeconds())}</small>
        </div>
        <p className="tp-date">
          {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </p>
        <p className="tp-meta">
          Week {isoWeek(now)} <span>/</span> Day {dayOfYear(now)} of {yearDays} <span>/</span>{" "}
          {leftInMonth === 0 ? "Last day of the month" : `${leftInMonth} day${leftInMonth === 1 ? "" : "s"} left this month`}
        </p>
        {todayRem.length > 0 && onOpenCalendar && (
          <div className="tp-rem" aria-label="Today's reminders">
            {todayRem.map((r) => (
              <button key={r.id} onClick={() => onOpenCalendar(key)} title={r.text || r.name}>
                {r.time && <em>{r.time}</em>}
                {r.name || "Reminder"}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="tp-progress">
        <div className="tp-row">
          <span>Today's habits</span>
          <b>
            {s.done}/{s.total}
          </b>
        </div>
        <div className="tp-bar">
          <i style={{ width: `${s.pct}%` }} />
        </div>
        <div className="tp-pct">{s.pct}%</div>

        {muslim && (
          <>
            <div className="tp-row tp-row-2">
              <span>Today's salah</span>
              <b>
                {prayed}/{MAIN.length}
              </b>
            </div>
            <div className="tp-bar">
              <i style={{ width: `${salahPct}%` }} />
            </div>
            <div className="tp-pct">{salahPct}%</div>
          </>
        )}
        {!muslim && (
          <>
            <div className="tp-row tp-row-2">
              <span>This week</span>
              <b>
                {week.done}/{week.total}
              </b>
            </div>
            <div className="tp-bar">
              <i style={{ width: `${week.pct}%` }} />
            </div>
            <div className="tp-pct">{week.pct}%</div>
          </>
        )}
        <button className="tp-go" onClick={onOpenToday}>
          Log today
        </button>
      </div>

      <dl className="tp-stats">
        <div>
          <dt>Feel</dt>
          <dd>{s.feel == null ? "–" : `${s.feel}/10`}</dd>
        </div>
        <div>
          <dt>Productive</dt>
          <dd>{s.productive == null ? "–" : `${s.productive}/10`}</dd>
        </div>
        <div>
          <dt>Energy</dt>
          <dd>{s.energy == null ? "–" : `${s.energy}/10`}</dd>
        </div>
        <div>
          <dt>Money today</dt>
          <dd>{fmtMoney(s.money)}</dd>
        </div>
        <div>
          <dt>Spent today</dt>
          <dd>{fmtMoney(s.spent)}</dd>
        </div>
        <div>
          <dt>Distracted</dt>
          <dd>{fmtMins(s.distracted)}</dd>
        </div>
        <div>
          <dt>Total money</dt>
          <dd>{fmtMoney(balance)}</dd>
        </div>
        <div>
          <dt>100% streak</dt>
          <dd>
            {run} day{run === 1 ? "" : "s"}
          </dd>
        </div>
      </dl>
    </section>
  );
}
