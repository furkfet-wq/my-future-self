import { useEffect, useMemo, useState } from "react";
import { dateKey } from "../lib/dates.js";
import { weekOf, dayStats, shiftKey, fmtMoney, fmtMins, isoWeek, DAY_NAMES, DAY_ABBR } from "../lib/week.js";
import { MAIN, SALAH } from "../lib/prayer.js";
import { habitsFor } from "../lib/habits.js";
import { REVIEW_MAX } from "../../shared/doc.js";

const WEEKS_BACK = 52;

// One week's numbers (Mon..Sun). Only days up to `todayKey` count.
function weekSummary(state, anyKey, todayKey) {
  const all = weekOf(anyKey).map((d, i) => ({ ...dayStats(state, dateKey(d)), name: DAY_NAMES[i], abbr: DAY_ABBR[i], date: d }));
  const days = all.filter((d) => d.key <= todayKey);
  const withHabits = days.filter((d) => d.total > 0);
  const pct = withHabits.length ? Math.round(withHabits.reduce((a, d) => a + d.pct, 0) / withHabits.length) : null;
  const prayed = days.reduce((n, d) => n + MAIN.filter((id) => state.salah?.[d.key]?.[id]).length, 0);
  const sum = (f) => Math.round(days.reduce((a, d) => a + (Number.isFinite(d[f]) ? d[f] : 0), 0) * 100) / 100;
  const avgOf = (f) => {
    const v = days.filter((d) => d[f] != null).map((d) => d[f]);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  };
  let best = null;
  let worst = null;
  for (const d of withHabits) {
    if (!best || d.pct > best.pct) best = d;
    if (!worst || d.pct < worst.pct) worst = d;
  }
  // each habit: done on how many of the days so far
  const habits = habitsFor(state.habits, days.length ? days[days.length - 1].key : anyKey).map((h) => {
    const done = days.filter((d) => state.checks[d.key]?.[h.id]).length;
    const working = days.filter((d) => !state.checks[d.key]?.[h.id] && state.crosses?.[d.key]?.[h.id]).length;
    return { id: h.id, name: h.name, done, working };
  });
  const prayers = SALAH.map((p) => ({ id: p.id, name: p.optional ? `${p.name} (optional)` : p.name, done: days.filter((d) => state.salah?.[d.key]?.[p.id]).length }));
  return {
    all,
    days,
    pct,
    salahPct: days.length ? Math.round((prayed / (days.length * MAIN.length)) * 100) : 0,
    made: sum("money"),
    spent: sum("spent"),
    distracted: sum("distracted"),
    feel: avgOf("feel"),
    productive: avgOf("productive"),
    energy: avgOf("energy"),
    perfect: withHabits.filter((d) => d.done === d.total).length,
    best,
    worst,
    habits,
    prayers,
  };
}

/* Review button on the Today card: a clipboard whose chart line draws itself on hover. */
export function ReviewButton({ onClick }) {
  return (
    <button className="tool-btn wr-btn" onClick={onClick} aria-label="Open weekly review" title="Weekly review">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <rect x="5" y="4" width="14" height="17" rx="2.5" />
        <path d="M9 4V2.8h6V4" />
        <path className="wr-line" d="M8 16.5l2.6-3 2.4 1.8 3-4.3" />
      </svg>
    </button>
  );
}

/* The weekly review as a window (from the button, any day). */
export function WeeklyReviewWindow({ onClose, ...props }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="cal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cal wr-win" role="dialog" aria-modal="true" aria-label="Weekly review">
        <WeeklyReview {...props} onClose={onClose} />
      </div>
    </div>
  );
}

const fmtScore = (v) => (v == null ? "–" : `${v}/10`);

/* Weekly review: this week (or an earlier one) day by day, each habit and prayer, averages, money and a note.
   Only days that have already happened count. */
export default function WeeklyReview({ state, muslim, onReview, onClose }) {
  const todayKey = dateKey(new Date());
  const [back, setBack] = useState(0); // weeks back from this one
  const anchor = shiftKey(todayKey, -7 * back);
  const monKey = dateKey(weekOf(anchor)[0]);
  const lastMonKey = shiftKey(monKey, -7);
  const now = useMemo(() => weekSummary(state, anchor, todayKey), [state, anchor, todayKey]);
  const last = useMemo(() => weekSummary(state, lastMonKey, todayKey), [state, lastMonKey, todayKey]);
  const diff = now.pct != null && last.pct != null ? now.pct - last.pct : null;
  const text = state.reviews?.[monKey] || "";
  const lastText = state.reviews?.[lastMonKey] || "";
  const mon = weekOf(anchor)[0];
  const sun = weekOf(anchor)[6];
  const range = `${mon.getDate()} ${mon.toLocaleDateString("en-GB", { month: "short" })} – ${sun.getDate()} ${sun.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`;
  const nDays = now.days.length;
  const goodBest = now.best && now.best.pct > 0;
  const net = Math.round((now.made - now.spent) * 100) / 100;
  // trophies earned in this week (Muslim mode off: this card takes the salah card's place)
  const monK = dateKey(mon);
  const sunK = dateKey(sun);
  const trophyDays = Object.values(state.trophies || {});
  const trophiesWeek = trophyDays.filter((d) => d >= monK && d <= sunK).length;
  // most and least done habit this week (ties: the one higher in your list)
  const ranked = nDays ? [...now.habits].sort((a, b) => b.done - a.done) : [];
  const topHabit = ranked.length && ranked[0].done > 0 ? ranked[0] : null;
  const lowHabit = ranked.length > 1 && ranked[ranked.length - 1].done < ranked[0].done ? ranked.reduce((lo, h) => (h.done < lo.done ? h : lo), ranked[0]) : null;

  return (
    <section className={`card wr${onClose ? " wr-in-win" : ""}`} aria-label="Weekly review">
      <div className="wr-head">
        <div>
          <h2>Weekly review</h2>
          <p className="wr-sub">
            Week {isoWeek(mon)} · {range}
            {back === 0 ? ` · so far ${nDays} day${nDays === 1 ? "" : "s"} (Monday to today)` : ""}
          </p>
        </div>
        <div className="wr-nav">
          <button className="np-icon" onClick={() => setBack((b) => Math.min(WEEKS_BACK, b + 1))} disabled={back >= WEEKS_BACK} aria-label="Week before">
            ‹
          </button>
          <button className="cal-small" onClick={() => setBack(0)} disabled={back === 0}>
            This week
          </button>
          <button className="np-icon" onClick={() => setBack((b) => Math.max(0, b - 1))} disabled={back === 0} aria-label="Week after">
            ›
          </button>
          {onClose && (
            <button className="np-icon" onClick={onClose} aria-label="Close weekly review" title="Close (Esc)">
              ×
            </button>
          )}
        </div>
      </div>

      {/* day by day */}
      <div className="wr-days">
        {now.all.map((d) => {
          const future = d.key > todayKey;
          return (
            <div key={d.key} className={`wr-day${future ? " future" : ""}${d.key === todayKey ? " today" : ""}${goodBest && d.key === now.best.key ? " best" : ""}`}>
              <span>{d.abbr}</span>
              <small>{d.date.getDate()}</small>
              <div className="wr-ring" style={{ "--p": future ? 0 : d.pct }}>
                <b>{future ? "–" : `${d.pct}%`}</b>
              </div>
              <em>{future ? "to come" : `${d.done}/${d.total}`}</em>
            </div>
          );
        })}
      </div>

      <div className="wr-stats">
        <div className="wr-big">
          <span>Habits</span>
          <b>{now.pct == null ? "–" : `${now.pct}%`}</b>
          {diff != null && (
            <em className={diff > 0 ? "up" : diff < 0 ? "down" : ""}>
              {diff > 0 ? "▲" : diff < 0 ? "▼" : "="} {Math.abs(diff)}% vs week before ({last.pct}%)
            </em>
          )}
        </div>
        <div>
          <span>Best day</span>
          <b>{goodBest ? now.best.name : "–"}</b>
          <em>{goodBest ? `${now.best.pct}% done` : "no habits done yet"}</em>
        </div>
        <div>
          <span>Worst day</span>
          <b>{goodBest && now.worst.key !== now.best.key ? now.worst.name : "–"}</b>
          <em>{goodBest && now.worst.key !== now.best.key ? `${now.worst.pct}% done` : "–"}</em>
        </div>
        <div>
          <span>100% days</span>
          <b>{now.perfect}</b>
          <em>
            of {nDays} day{nDays === 1 ? "" : "s"}
          </em>
        </div>
        {muslim ? (
          <div>
            <span>Salah prayed</span>
            <b>{now.salahPct}%</b>
            <em>5 daily prayers</em>
          </div>
        ) : (
          <div>
            <span>Trophies</span>
            <b>🏆 {trophiesWeek}</b>
            <em>
              earned this week · {trophyDays.length} in total
            </em>
          </div>
        )}
        <div>
          <span>Made / spent</span>
          <b>
            {fmtMoney(now.made)} / {fmtMoney(now.spent)}
          </b>
          <em className={net < 0 ? "down" : ""}>
            net {net >= 0 ? "+" : ""}
            {fmtMoney(net)}
          </em>
        </div>
        <div>
          <span>Feel · Productive · Energy</span>
          <b>
            {fmtScore(now.feel)} · {fmtScore(now.productive)} · {fmtScore(now.energy)}
          </b>
          <em>averages from your logs</em>
        </div>
        <div>
          <span>Distracted</span>
          <b>{now.distracted ? fmtMins(now.distracted) : "–"}</b>
          <em>in total</em>
        </div>
        <div>
          <span>Top habit</span>
          <b className="wr-name" title={topHabit?.name}>
            {topHabit ? topHabit.name : "–"}
          </b>
          <em>{topHabit ? `done ${topHabit.done} of ${nDays} day${nDays === 1 ? "" : "s"}` : "no habits done yet"}</em>
        </div>
        <div>
          <span>Needs work</span>
          <b className="wr-name" title={lowHabit?.name}>
            {lowHabit ? lowHabit.name : "–"}
          </b>
          <em className={lowHabit ? "down" : ""}>{lowHabit ? `done ${lowHabit.done} of ${nDays} day${nDays === 1 ? "" : "s"}` : "all habits even"}</em>
        </div>
      </div>

      <div className={`wr-lists${muslim ? "" : " one"}`}>
        <div className="wr-list">
          <h3>Habits</h3>
          {now.habits.length === 0 && <p className="cal-none">No habits this week.</p>}
          {now.habits.map((h) => (
            <div key={h.id} className="wr-row">
              <span title={h.name}>{h.name}</span>
              <div className="wr-meter">
                <i style={{ width: `${nDays ? (h.done / nDays) * 100 : 0}%` }} />
              </div>
              <b>
                {h.done}/{nDays}
              </b>
              <small title="Days marked working on it">{h.working > 0 ? `🕒 ${h.working}` : ""}</small>
            </div>
          ))}
        </div>
        {muslim && (
          <div className="wr-list">
            <h3>Salah</h3>
            {now.prayers.map((p) => (
              <div key={p.id} className="wr-row">
                <span>{p.name}</span>
                <div className="wr-meter">
                  <i style={{ width: `${nDays ? (p.done / nDays) * 100 : 0}%` }} />
                </div>
                <b>
                  {p.done}/{nDays}
                </b>
                <small />
              </div>
            ))}
          </div>
        )}
      </div>

      {lastText && (
        <p className="wr-last">
          The week before you said: <i>“{lastText}”</i>
        </p>
      )}
      <label className="wr-note">
        <span>What will I do better next week?</span>
        <textarea value={text} maxLength={REVIEW_MAX} rows={3} placeholder="One thing to improve…" onChange={(e) => onReview(monKey, e.target.value)} />
        <small>
          {text.length}/{REVIEW_MAX}
        </small>
      </label>
    </section>
  );
}
