import { useEffect, useMemo } from "react";
import { dateKey } from "../lib/dates.js";
import { weekOf, dayStats, shiftKey, fmtMoney, DAY_NAMES } from "../lib/week.js";
import { MAIN } from "../lib/prayer.js";
import { REVIEW_MAX } from "../../shared/doc.js";

// One week's numbers (Mon..Sun, only days up to `todayKey`).
function weekSummary(state, anyKey, todayKey) {
  const days = weekOf(anyKey)
    .map((d, i) => ({ ...dayStats(state, dateKey(d)), name: DAY_NAMES[i] }))
    .filter((d) => d.key <= todayKey);
  const withHabits = days.filter((d) => d.total > 0);
  const pct = withHabits.length ? Math.round(withHabits.reduce((a, d) => a + d.pct, 0) / withHabits.length) : null;
  const prayed = days.reduce((n, d) => n + MAIN.filter((id) => state.salah?.[d.key]?.[id]).length, 0);
  const sum = (f) => Math.round(days.reduce((a, d) => a + (Number.isFinite(d[f]) ? d[f] : 0), 0) * 100) / 100;
  let best = null;
  let worst = null;
  for (const d of withHabits) {
    if (!best || d.pct > best.pct) best = d;
    if (!worst || d.pct < worst.pct) worst = d;
  }
  return { days, pct, salahPct: days.length ? Math.round((prayed / (days.length * MAIN.length)) * 100) : 0, made: sum("money"), spent: sum("spent"), best, worst };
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

/* The weekly review as a window (from the button, any day): same card, this week up to today. */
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

/* Weekly review: best and worst day, habit % against last week, and one line about next week.
   Only days of this week that have already happened count (Monday up to today). */
export default function WeeklyReview({ state, muslim, onReview, onClose }) {
  const todayKey = dateKey(new Date());
  const monKey = dateKey(weekOf(todayKey)[0]);
  const lastMonKey = shiftKey(monKey, -7);
  const now = useMemo(() => weekSummary(state, todayKey, todayKey), [state, todayKey]);
  const last = useMemo(() => weekSummary(state, lastMonKey, todayKey), [state, lastMonKey, todayKey]);
  const diff = now.pct != null && last.pct != null ? now.pct - last.pct : null;
  const text = state.reviews?.[monKey] || "";
  const lastText = state.reviews?.[lastMonKey] || "";

  return (
    <section className="card wr" aria-label="Weekly review">
      <h2>
        Weekly review <small>{onClose ? `This week so far: ${now.days.length} day${now.days.length === 1 ? "" : "s"} (Monday to today)` : "Every Sunday: how this week went"}</small>
        {onClose && (
          <button className="np-icon wr-close" onClick={onClose} aria-label="Close weekly review" title="Close">
            ×
          </button>
        )}
      </h2>
      <div className="wr-stats">
        <div className="wr-big">
          <span>Habits this week</span>
          <b>{now.pct == null ? "–" : `${now.pct}%`}</b>
          {diff != null && (
            <em className={diff > 0 ? "up" : diff < 0 ? "down" : ""}>
              {diff > 0 ? "▲" : diff < 0 ? "▼" : "="} {Math.abs(diff)}% vs last week ({last.pct}%)
            </em>
          )}
        </div>
        <div>
          <span>Best day</span>
          <b>{now.best && now.best.pct > 0 ? `${now.best.name} · ${now.best.pct}%` : "–"}</b>
        </div>
        <div>
          <span>Worst day</span>
          <b>{now.worst && now.best?.pct > 0 && now.worst !== now.best ? `${now.worst.name} · ${now.worst.pct}%` : "–"}</b>
        </div>
        {muslim && (
          <div>
            <span>Salah prayed</span>
            <b>{now.salahPct}%</b>
          </div>
        )}
        <div>
          <span>Made / spent</span>
          <b>
            {fmtMoney(now.made)} / {fmtMoney(now.spent)}
          </b>
        </div>
      </div>
      {lastText && (
        <p className="wr-last">
          Last week you said: <i>“{lastText}”</i>
        </p>
      )}
      <label className="wr-note">
        <span>What will I do better next week?</span>
        <textarea value={text} maxLength={REVIEW_MAX} rows={2} placeholder="One thing to improve…" onChange={(e) => onReview(monKey, e.target.value)} />
      </label>
    </section>
  );
}
