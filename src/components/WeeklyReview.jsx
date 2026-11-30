import { useMemo } from "react";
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

/* Sunday's weekly review: best and worst day, habit % against last week, and one line about next week. */
export default function WeeklyReview({ state, muslim, onReview }) {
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
        Weekly review <small>Every Sunday: how this week went</small>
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
