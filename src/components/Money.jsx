import { useEffect, useMemo, useState } from "react";
import { dateKey, MONTH_NAMES } from "../lib/dates.js";
import { fmtMoney } from "../lib/week.js";
import { SPEND_CATS, MAX_GOALS } from "../../shared/doc.js";
import "./money.css";

// Category names and their slice colours in the chart (greys and one white, to match the black and white app)
export const CAT_INFO = {
  food: { name: "Food", c: "#ffffff" },
  transport: { name: "Transport", c: "#d4d4d4" },
  shopping: { name: "Shopping", c: "#a8a8a8" },
  bills: { name: "Bills", c: "#7d7d7d" },
  fun: { name: "Fun", c: "#5a5a5a" },
  health: { name: "Health", c: "#c0c0c0" },
  other: { name: "Other", c: "#8f8f8f" },
};
const UNSORTED = { name: "Not sorted", c: "#2f2f2f" };
const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const prettyDay = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

/* Money button: a £ banknote. On hover a second note slides out from behind and the front one flutters. */
export function MoneyButton({ onClick }) {
  return (
    <button className="tool-btn mn-btn" onClick={onClick} aria-label="Open money: spending and savings goals" title="Money">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <rect className="mn-note-back" x="3.5" y="5" width="17" height="10" rx="1.6" />
        <g className="mn-note">
          <rect x="2" y="8" width="20" height="11" rx="1.8" />
          <path d="M5 11v5M19 11v5" />
          <text x="12" y="16.6" textAnchor="middle" className="mn-pound-sign">
            £
          </text>
        </g>
      </svg>
    </button>
  );
}

/* Donut chart of one month's spending by category. */
function Donut({ parts, total }) {
  const R = 54;
  const C = 2 * Math.PI * R;
  let at = 0;
  return (
    <svg className="mn-donut" viewBox="0 0 140 140" role="img" aria-label={`Spending this month: ${fmtMoney(total)}`}>
      <circle cx="70" cy="70" r={R} className="mn-donut-bg" />
      {total > 0 &&
        parts.map((p) => {
          const len = (p.v / total) * C;
          const el = (
            <circle
              key={p.id}
              cx="70"
              cy="70"
              r={R}
              className="mn-slice"
              stroke={p.c}
              strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`}
              strokeDashoffset={-at}
              transform="rotate(-90 70 70)"
            >
              <title>{`${p.name}: ${fmtMoney(p.v)}`}</title>
            </circle>
          );
          at += len;
          return el;
        })}
      <text x="70" y="66" textAnchor="middle" className="mn-donut-lbl">
        Spent
      </text>
      <text x="70" y="86" textAnchor="middle" className="mn-donut-num">
        {fmtMoney(total)}
      </text>
    </svg>
  );
}

function GoalCard({ g, balance, onDelete }) {
  const [asking, setAsking] = useState(false);
  const have = Math.max(0, balance);
  const pct = Math.min(100, Math.round((have / g.target) * 100));
  const left = Math.max(0, Math.round((g.target - have) * 100) / 100);
  let pace = "";
  if (left > 0 && g.by) {
    const [y, m, d] = g.by.split("-").map(Number);
    const end = new Date(y, m - 1, d);
    const days = Math.ceil((end - new Date()) / 86400000);
    if (days <= 0) pace = "The date has passed";
    else {
      const months = days / 30.44;
      pace = months >= 1 ? `${fmtMoney(Math.ceil((left / months) * 100) / 100)} a month to make it` : `${fmtMoney(left)} in ${days} day${days === 1 ? "" : "s"}`;
    }
  }
  return (
    <div className={`mn-goal${pct >= 100 ? " done" : ""}`}>
      <div className="mn-goal-top">
        <b>{g.name || "Savings goal"}</b>
        <span>
          {fmtMoney(have)} / {fmtMoney(g.target)}
        </span>
      </div>
      <div className="mn-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.name || "Goal"}: ${pct}%`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="mn-goal-foot">
        <small>
          {pct >= 100 ? "Reached! 🎉" : `${pct}% · ${fmtMoney(left)} to go`}
          {g.by && ` · by ${prettyDay(g.by)}`}
          {pace && ` · ${pace}`}
        </small>
        {asking ? (
          <span className="cal-ask">
            Delete?
            <button className="cal-small danger" onClick={onDelete}>
              Delete
            </button>
            <button className="cal-small" onClick={() => setAsking(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button className="cal-small" onClick={() => setAsking(true)}>
            Delete
          </button>
        )}
      </div>
    </div>
  );
}

/* The money window: add spending with a category (it also counts as that day's "Spent"), see a month by
   category, and keep savings goals (progress = Total money). */
export function Money({ state, balance, actions, onClose }) {
  const today = new Date();
  const [offset, setOffset] = useState(0); // months back from this one
  const view = new Date(today.getFullYear(), today.getMonth() - offset, 1);
  const monthPrefix = `${view.getFullYear()}-${String(view.getMonth() + 1).padStart(2, "0")}-`;
  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState("food");
  const [day, setDay] = useState(dateKey(today));
  const [msg, setMsg] = useState("");
  const [gName, setGName] = useState("");
  const [gTarget, setGTarget] = useState("");
  const [gBy, setGBy] = useState("");
  const goals = state.goals || [];

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  const month = useMemo(() => {
    const byCat = Object.fromEntries(SPEND_CATS.map((c) => [c, 0]));
    const rows = [];
    for (const [k, cats] of Object.entries(state.spending || {})) {
      if (!k.startsWith(monthPrefix)) continue;
      for (const [c, v] of Object.entries(cats)) {
        byCat[c] = (byCat[c] || 0) + v;
        rows.push({ key: k, cat: c, v });
      }
    }
    let spent = 0;
    let made = 0;
    for (const [k, log] of Object.entries(state.logs || {})) {
      if (!k.startsWith(monthPrefix)) continue;
      if (Number.isFinite(log.spent)) spent += log.spent;
      if (Number.isFinite(log.money)) made += log.money;
    }
    const sorted = Object.values(byCat).reduce((a, b) => a + b, 0);
    const parts = SPEND_CATS.filter((c) => byCat[c] > 0).map((c) => ({ id: c, ...CAT_INFO[c], v: Math.round(byCat[c] * 100) / 100 }));
    const unsorted = Math.round((spent - sorted) * 100) / 100;
    if (unsorted > 0) parts.push({ id: "unsorted", ...UNSORTED, v: unsorted });
    rows.sort((a, b) => (a.key === b.key ? a.cat.localeCompare(b.cat) : b.key.localeCompare(a.key)));
    return { parts, rows, spent: Math.round(Math.max(spent, sorted) * 100) / 100, made: Math.round(made * 100) / 100 };
  }, [state.spending, state.logs, monthPrefix]);

  function addSpend(e) {
    e.preventDefault();
    const v = Math.round(parseFloat(amount) * 100) / 100;
    if (!(v > 0) || v > 1_000_000_000) return setMsg("Type an amount above £0.");
    if (day > dateKey(today)) return setMsg("Pick today or a past day.");
    actions.addSpend(day, cat, v);
    setAmount("");
    setMsg(`Added ${fmtMoney(v)} ${CAT_INFO[cat].name.toLowerCase()} on ${prettyDay(day)}.`);
  }

  function addGoal(e) {
    e.preventDefault();
    const t = Math.round(parseFloat(gTarget) * 100) / 100;
    if (!(t > 0) || goals.length >= MAX_GOALS) return;
    actions.setGoals([...goals, { id: newId(), name: gName.trim().slice(0, 40), target: t, by: gBy }]);
    setGName("");
    setGTarget("");
    setGBy("");
  }

  return (
    <div className="cal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cal mn" role="dialog" aria-modal="true" aria-label="Money">
        <div className="cal-head">
          <b>Money</b>
          <div className="mn-sum">
            <span>
              Total money <b>{fmtMoney(balance)}</b>
            </span>
          </div>
          <button className="np-icon" onClick={onClose} aria-label="Close money" title="Close">
            ×
          </button>
        </div>

        <div className="cal-body mn-body">
          <div className="mn-left">
            <form className="mn-add" onSubmit={addSpend}>
              <h3>Add spending</h3>
              <div className="mn-row">
                <label className="cal-field mn-amount">
                  <span>Amount</span>
                  <span className="mn-pound">
                    £
                    <input type="number" step="0.01" min="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" aria-label="Amount in pounds" />
                  </span>
                </label>
                <label className="cal-field">
                  <span>Day</span>
                  <input type="date" value={day} max={dateKey(today)} onChange={(e) => e.target.value && setDay(e.target.value)} />
                </label>
              </div>
              <div className="mn-cats" role="radiogroup" aria-label="Category">
                {SPEND_CATS.map((c) => (
                  <button type="button" key={c} role="radio" aria-checked={cat === c} className={`mn-cat${cat === c ? " on" : ""}`} onClick={() => setCat(c)}>
                    <i style={{ background: CAT_INFO[c].c }} />
                    {CAT_INFO[c].name}
                  </button>
                ))}
              </div>
              <button type="submit" className="cal-add mn-go" disabled={!amount}>
                + Add spending
              </button>
              <small className="mn-msg" aria-live="polite">
                {msg || "It also counts as that day's “Spent” in your log."}
              </small>
            </form>

            <div className="mn-month">
              <div className="cal-nav">
                <button className="np-icon" onClick={() => setOffset((o) => o + 1)} disabled={offset >= 24} aria-label="Previous month">
                  ‹
                </button>
                <h3>
                  {MONTH_NAMES[view.getMonth()]} {view.getFullYear()}
                </h3>
                <button className="np-icon" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label="Next month">
                  ›
                </button>
              </div>
              <div className="mn-chart">
                <Donut parts={month.parts} total={month.parts.reduce((a, p) => a + p.v, 0)} />
                <ul className="mn-legend">
                  {month.parts.length === 0 && <li className="cal-none">No spending this month.</li>}
                  {month.parts.map((p) => (
                    <li key={p.id}>
                      <i style={{ background: p.c }} />
                      <span>{p.name}</span>
                      <b>{fmtMoney(p.v)}</b>
                    </li>
                  ))}
                  <li className="mn-made">
                    <span>Made this month</span>
                    <b>{fmtMoney(month.made)}</b>
                  </li>
                </ul>
              </div>
              {month.rows.length > 0 && (
                <div className="mn-list">
                  {month.rows.map((r) => (
                    <div key={`${r.key}-${r.cat}`} className="mn-item">
                      <span>{prettyDay(r.key)}</span>
                      <span>
                        <i style={{ background: CAT_INFO[r.cat].c }} />
                        {CAT_INFO[r.cat].name}
                      </span>
                      <b>{fmtMoney(r.v)}</b>
                      <button className="np-tab-x" onClick={() => actions.removeSpend(r.key, r.cat)} aria-label={`Remove ${CAT_INFO[r.cat].name} on ${prettyDay(r.key)}`} title="Remove (also takes it off that day's Spent)">
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <aside className="cal-side mn-goals" aria-label="Savings goals">
            <h3>Savings goals</h3>
            <p className="cal-none">Progress is your Total money.</p>
            {goals.map((g) => (
              <GoalCard key={g.id} g={g} balance={balance} onDelete={() => actions.setGoals(goals.filter((x) => x.id !== g.id))} />
            ))}
            {goals.length < MAX_GOALS ? (
              <form className="cal-card mn-goal-add" onSubmit={addGoal}>
                <label className="cal-field">
                  <span>Goal</span>
                  <input value={gName} maxLength={40} placeholder="e.g. New laptop" onChange={(e) => setGName(e.target.value)} />
                </label>
                <div className="mn-row">
                  <label className="cal-field mn-amount">
                    <span>Target</span>
                    <span className="mn-pound">
                      £
                      <input type="number" step="0.01" min="0.01" inputMode="decimal" value={gTarget} placeholder="500" onChange={(e) => setGTarget(e.target.value)} aria-label="Target in pounds" />
                    </span>
                  </label>
                  <label className="cal-field">
                    <span>By (optional)</span>
                    <input type="date" value={gBy} min={dateKey(today)} onChange={(e) => setGBy(e.target.value)} />
                  </label>
                </div>
                <button type="submit" className="cal-add" disabled={!(parseFloat(gTarget) > 0)}>
                  + Add goal
                </button>
              </form>
            ) : (
              <p className="cal-none">You have {MAX_GOALS} goals (the most).</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
