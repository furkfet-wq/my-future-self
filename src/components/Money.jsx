import { useEffect, useMemo, useState } from "react";
import { dateKey, MONTH_NAMES } from "../lib/dates.js";
import { fmtMoney, shiftKey } from "../lib/week.js";
import { SPEND_CATS, MAX_GOALS, CAT_NAME_MAX } from "../../shared/doc.js";
import "./money.css";

// Default category names, icons and slice colours (greys and white, to match the black and white app)
export const CAT_INFO = {
  food: { name: "Food", icon: "🍔", c: "#ffffff" },
  transport: { name: "Transport", icon: "🚌", c: "#d4d4d4" },
  shopping: { name: "Shopping", icon: "🛍️", c: "#a8a8a8" },
  bills: { name: "Bills", icon: "🧾", c: "#7d7d7d" },
  fun: { name: "Fun", icon: "🎮", c: "#5a5a5a" },
  health: { name: "Health", icon: "💊", c: "#c0c0c0" },
  other: { name: "Other", icon: "📦", c: "#8f8f8f" },
};
const UNSORTED = { name: "Not sorted", icon: "•", c: "#2f2f2f" };
const QUICK = [5, 10, 20, 50, 100];
const TABS = [
  ["overview", "Overview"],
  ["spend", "Spending"],
  ["income", "Income"],
  ["budgets", "Budgets"],
  ["goals", "Goals"],
  ["custom", "Customize"],
];
const TAB_KEY = "mfs-money-tab-v1";
const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const r2 = (v) => Math.round(v * 100) / 100;
const prettyDay = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};
const monthPrefixOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-`;
const DEFAULT_PREFS = { names: {}, hidden: [], def: "food", budget: null, budgets: {} };

/* Money button: a £ banknote. On hover a second note slides out from behind and the front one flutters. */
export function MoneyButton({ onClick }) {
  return (
    <button className="tool-btn mn-btn" onClick={onClick} aria-label="Open money: spending, income, budgets and savings goals" title="Money">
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

/* Donut chart: spending by category. */
function Donut({ parts, size = 220, label = "Spent" }) {
  const total = parts.reduce((a, p) => a + p.v, 0);
  const R = 54;
  const C = 2 * Math.PI * R;
  let at = 0;
  return (
    <svg className="mn-donut" style={{ width: size, height: size }} viewBox="0 0 140 140" role="img" aria-label={`${label}: ${fmtMoney(r2(total))}`}>
      <circle cx="70" cy="70" r={R} className="mn-donut-bg" />
      {total > 0 &&
        parts.map((p) => {
          const len = (p.v / total) * C;
          const el = (
            <circle key={p.id} cx="70" cy="70" r={R} className="mn-slice" stroke={p.c} strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-at} transform="rotate(-90 70 70)">
              <title>{`${p.name}: ${fmtMoney(p.v)} (${Math.round((p.v / total) * 100)}%)`}</title>
            </circle>
          );
          at += len;
          return el;
        })}
      <text x="70" y="64" textAnchor="middle" className="mn-donut-lbl">
        {label}
      </text>
      <text x="70" y="84" textAnchor="middle" className="mn-donut-num">
        {fmtMoney(r2(total))}
      </text>
    </svg>
  );
}

/* Bars: money spent each day over the last 30 days (money made as a thin line on top). */
function DayBars({ days }) {
  const max = Math.max(1, ...days.map((d) => Math.max(d.spent, d.made)));
  const W = 900;
  const H = 180;
  const bw = W / days.length;
  return (
    <svg className="mn-bars" viewBox={`0 0 ${W} ${H + 22}`} role="img" aria-label="Spent and made each day, last 30 days">
      {[0.25, 0.5, 0.75, 1].map((t) => (
        <line key={t} x1="0" x2={W} y1={H - H * t} y2={H - H * t} className="mn-grid" />
      ))}
      {days.map((d, i) => {
        const h = (d.spent / max) * (H - 6);
        const mh = (d.made / max) * (H - 6);
        return (
          <g key={d.key} className="mn-bar-g">
            <rect x={i * bw + bw * 0.18} y={H - h} width={bw * 0.64} height={Math.max(h, d.spent ? 2 : 0)} rx="3" className="mn-bar-spent" />
            {d.made > 0 && <rect x={i * bw + bw * 0.1} y={H - mh - 1.5} width={bw * 0.8} height="3" rx="1.5" className="mn-bar-made" />}
            <rect x={i * bw} y="0" width={bw} height={H} fill="transparent">
              <title>{`${prettyDay(d.key)}: spent ${fmtMoney(d.spent)}${d.made ? `, made ${fmtMoney(d.made)}` : ""}`}</title>
            </rect>
            {(i % 5 === 0 || i === days.length - 1) && (
              <text x={i * bw + bw / 2} y={H + 16} textAnchor="middle" className="mn-axis">
                {Number(d.key.slice(8))}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Stat({ label, value, sub, tone }) {
  return (
    <div className={`mn-stat${tone ? ` ${tone}` : ""}`}>
      <span>{label}</span>
      <b>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

function Meter({ label, used, limit }) {
  const pct = limit ? Math.round((used / limit) * 100) : 0;
  const over = limit && used > limit;
  return (
    <div className={`mn-meter${over ? " over" : pct >= 80 ? " near" : ""}`}>
      <div className="mn-meter-top">
        <b>{label}</b>
        <span>
          {fmtMoney(r2(used))} of {fmtMoney(limit)}
        </span>
      </div>
      <div className="mn-bar" role="progressbar" aria-valuenow={Math.min(pct, 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`${label}: ${pct}% of budget`}>
        <i style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <small>{over ? `${fmtMoney(r2(used - limit))} over budget` : `${fmtMoney(r2(limit - used))} left · ${pct}% used`}</small>
    </div>
  );
}

function GoalCard({ g, balance, onDelete }) {
  const [asking, setAsking] = useState(false);
  const have = Math.max(0, balance);
  const pct = Math.min(100, Math.round((have / g.target) * 100));
  const left = Math.max(0, r2(g.target - have));
  let pace = "";
  if (left > 0 && g.by) {
    const [y, m, d] = g.by.split("-").map(Number);
    const days = Math.ceil((new Date(y, m - 1, d) - new Date()) / 86400000);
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
      <div className="mn-goal-pct">{pct}%</div>
      <div className="mn-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${g.name || "Goal"}: ${pct}%`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="mn-goal-foot">
        <small>
          {pct >= 100 ? "Reached! 🎉" : `${fmtMoney(left)} to go`}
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

// amount box with £ in front and quick amounts under it
function AmountInput({ value, onChange, label }) {
  return (
    <div className="mn-amountbox">
      <label className="mn-big-in">
        <span>£</span>
        <input type="number" step="0.01" min="0.01" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0.00" aria-label={label} />
      </label>
      <div className="mn-quick">
        {QUICK.map((q) => (
          <button type="button" key={q} onClick={() => onChange(String(r2((parseFloat(value) || 0) + q)))} title={`Add £${q}`}>
            +£{q}
          </button>
        ))}
        <button type="button" onClick={() => onChange("")} title="Clear">
          Clear
        </button>
      </div>
    </div>
  );
}

// £ box that saves when you leave it (empty = no budget)
function BudgetInput({ label, value, onChange }) {
  const [text, setText] = useState(value == null ? "" : String(value));
  useEffect(() => setText(value == null ? "" : String(value)), [value]);
  const save = () => {
    const v = r2(parseFloat(text));
    onChange(v > 0 ? v : null);
  };
  return (
    <label className="mn-budget-in">
      <span>{label}</span>
      <span className="mn-pound">
        £
        <input type="number" step="1" min="0" inputMode="decimal" value={text} placeholder="No budget" onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      </span>
    </label>
  );
}

/* The money window: full screen like the clock. Overview, spending by category, income, budgets, savings goals
   and your own category names. Spending also counts as that day's "Spent", income as that day's "Money made". */
export function Money({ state, balance, actions, onClose }) {
  const today = new Date();
  const todayKey = dateKey(today);
  const prefs = { ...DEFAULT_PREFS, ...(state.moneyPrefs || {}) };
  const catName = (c) => prefs.names?.[c] || CAT_INFO[c].name;
  const shownCats = SPEND_CATS.filter((c) => !prefs.hidden?.includes(c));
  const setPrefs = (patch) => actions.setMoneyPrefs({ ...prefs, ...patch });

  const [tab, setTabState] = useState(() => {
    const t = localStorage.getItem(TAB_KEY);
    return TABS.some(([id]) => id === t) ? t : "overview";
  });
  const setTab = (t) => {
    setTabState(t);
    try {
      localStorage.setItem(TAB_KEY, t);
    } catch {
      /* ignore */
    }
  };
  const [offset, setOffset] = useState(0); // months back from this one
  const view = new Date(today.getFullYear(), today.getMonth() - offset, 1);
  const prefix = monthPrefixOf(view);
  const lastPrefix = monthPrefixOf(new Date(view.getFullYear(), view.getMonth() - 1, 1));
  const monthName = `${MONTH_NAMES[view.getMonth()]} ${view.getFullYear()}`;

  const [amount, setAmount] = useState("");
  const [cat, setCat] = useState(prefs.def && shownCats.includes(prefs.def) ? prefs.def : shownCats[0]);
  const [day, setDay] = useState(todayKey);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("all");
  const [inAmount, setInAmount] = useState("");
  const [inDay, setInDay] = useState(todayKey);
  const [inMsg, setInMsg] = useState("");
  const [gName, setGName] = useState("");
  const [gTarget, setGTarget] = useState("");
  const [gBy, setGBy] = useState("");
  const goals = state.goals || [];

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  // everything about the month on screen (and the one before, for comparing)
  const m = useMemo(() => {
    const byCat = Object.fromEntries(SPEND_CATS.map((c) => [c, 0]));
    const rows = [];
    for (const [k, cats] of Object.entries(state.spending || {})) {
      if (!k.startsWith(prefix)) continue;
      for (const [c, v] of Object.entries(cats)) {
        byCat[c] += v;
        rows.push({ key: k, cat: c, v });
      }
    }
    let spent = 0;
    let made = 0;
    let lastSpent = 0;
    let lastMade = 0;
    const incomeRows = [];
    for (const [k, log] of Object.entries(state.logs || {})) {
      if (k.startsWith(prefix)) {
        if (Number.isFinite(log.spent)) spent += log.spent;
        if (Number.isFinite(log.money)) {
          made += log.money;
          if (log.money) incomeRows.push({ key: k, v: log.money });
        }
      } else if (k.startsWith(lastPrefix)) {
        if (Number.isFinite(log.spent)) lastSpent += log.spent;
        if (Number.isFinite(log.money)) lastMade += log.money;
      }
    }
    const sorted = Object.values(byCat).reduce((a, b) => a + b, 0);
    const parts = SPEND_CATS.filter((c) => byCat[c] > 0).map((c) => ({ id: c, ...CAT_INFO[c], name: catName(c), v: r2(byCat[c]) }));
    parts.sort((a, b) => b.v - a.v);
    const unsorted = r2(spent - sorted);
    if (unsorted > 0) parts.push({ id: "unsorted", ...UNSORTED, v: unsorted });
    rows.sort((a, b) => (a.key === b.key ? a.cat.localeCompare(b.cat) : b.key.localeCompare(a.key)));
    incomeRows.sort((a, b) => b.key.localeCompare(a.key));
    spent = r2(Math.max(spent, sorted));
    const isNow = offset === 0;
    const daysIn = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const daysGone = isNow ? today.getDate() : daysIn;
    return { byCat, parts, rows, incomeRows, spent, made: r2(made), lastSpent: r2(lastSpent), lastMade: r2(lastMade), daysGone, daysLeft: isNow ? daysIn - daysGone + 1 : 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- catName/view come from these
  }, [state.spending, state.logs, prefix, lastPrefix, offset, state.moneyPrefs]);

  // last 30 days, for the bars
  const last30 = useMemo(() => {
    const out = [];
    for (let i = 29; i >= 0; i--) {
      const k = shiftKey(todayKey, -i);
      const log = state.logs?.[k] || {};
      out.push({ key: k, spent: Number.isFinite(log.spent) ? log.spent : 0, made: Number.isFinite(log.money) ? log.money : 0 });
    }
    return out;
  }, [state.logs, todayKey]);

  const net = r2(m.made - m.spent);
  const spentDiff = m.lastSpent ? Math.round(((m.spent - m.lastSpent) / m.lastSpent) * 100) : null;
  const top = m.parts.find((p) => p.id !== "unsorted");
  const avg = m.daysGone ? r2(m.spent / m.daysGone) : 0;

  function addSpend(e) {
    e.preventDefault();
    const v = r2(parseFloat(amount));
    if (!(v > 0) || v > 1_000_000_000) return setMsg("Type an amount above £0.");
    if (day > todayKey) return setMsg("Pick today or a past day.");
    actions.addSpend(day, cat, v);
    setAmount("");
    setMsg(`Added ${fmtMoney(v)} ${catName(cat)} on ${prettyDay(day)}.`);
  }
  function addIncome(e) {
    e.preventDefault();
    const v = r2(parseFloat(inAmount));
    if (!(v > 0) || v > 1_000_000_000) return setInMsg("Type an amount above £0.");
    if (inDay > todayKey) return setInMsg("Pick today or a past day.");
    actions.addIncome(inDay, v);
    setInAmount("");
    setInMsg(`Added ${fmtMoney(v)} made on ${prettyDay(inDay)}.`);
  }
  function addGoal(e) {
    e.preventDefault();
    const t = r2(parseFloat(gTarget));
    if (!(t > 0) || goals.length >= MAX_GOALS) return;
    actions.setGoals([...goals, { id: newId(), name: gName.trim().slice(0, 40), target: t, by: gBy }]);
    setGName("");
    setGTarget("");
    setGBy("");
  }

  const monthNav = (
    <div className="mn-monthnav">
      <button className="np-icon" onClick={() => setOffset((o) => o + 1)} disabled={offset >= 24} aria-label="Previous month">
        ‹
      </button>
      <b>{monthName}</b>
      <button className="np-icon" onClick={() => setOffset((o) => Math.max(0, o - 1))} disabled={offset === 0} aria-label="Next month">
        ›
      </button>
    </div>
  );
  const shownRows = m.rows.filter((r) => filter === "all" || r.cat === filter);

  return (
    <div className="clk mnx" role="dialog" aria-modal="true" aria-label="Money">
      <div className="mnx-top">
        <span className="clk-now">Money</span>
        <button className="np-icon clk-close" onClick={onClose} aria-label="Close money" title="Close (Esc)">
          ×
        </button>
      </div>

      <div className="mnx-hero">
        <span>Total money</span>
        <b className={balance < 0 ? "neg" : ""}>{fmtMoney(r2(balance))}</b>
        <small>
          {monthName}: made {fmtMoney(m.made)} · spent {fmtMoney(m.spent)} ·{" "}
          <em className={net >= 0 ? "pos" : "neg"}>
            {net >= 0 ? "+" : ""}
            {fmtMoney(net)}
          </em>
        </small>
      </div>

      <div className="clk-tabs mnx-tabs" role="tablist" aria-label="Money">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="mnx-body">
        {tab === "overview" && (
          <>
            {monthNav}
            <div className="mn-stats">
              <Stat label="Made" value={fmtMoney(m.made)} sub={m.lastMade ? `last month ${fmtMoney(m.lastMade)}` : "nothing last month"} />
              <Stat label="Spent" value={fmtMoney(m.spent)} sub={spentDiff == null ? "nothing last month" : `${spentDiff > 0 ? "▲" : spentDiff < 0 ? "▼" : "="} ${Math.abs(spentDiff)}% vs last month`} tone={spentDiff > 0 ? "warn" : ""} />
              <Stat label="Net" value={`${net >= 0 ? "+" : ""}${fmtMoney(net)}`} sub={net >= 0 ? "You kept money" : "You spent more than you made"} tone={net < 0 ? "warn" : "good"} />
              <Stat label="Spent a day" value={fmtMoney(avg)} sub={`over ${m.daysGone} day${m.daysGone === 1 ? "" : "s"}`} />
              <Stat label="Top category" value={top ? `${top.icon} ${top.name}` : "–"} sub={top ? `${fmtMoney(top.v)} · ${Math.round((top.v / (m.spent || 1)) * 100)}%` : "no spending yet"} tone="word" />
              {prefs.budget ? (
                <Stat label="Budget left" value={fmtMoney(r2(prefs.budget - m.spent))} sub={`of ${fmtMoney(prefs.budget)} this month`} tone={m.spent > prefs.budget ? "warn" : ""} />
              ) : (
                <Stat label="Budget" value="Not set" sub="Set one in Budgets" />
              )}
            </div>
            <div className="mn-panels">
              <section className="mn-panel">
                <h3>By category</h3>
                <div className="mn-chart">
                  <Donut parts={m.parts} />
                  <ul className="mn-legend">
                    {m.parts.length === 0 && <li className="cal-none">No spending this month yet. Add some in Spending.</li>}
                    {m.parts.map((p) => (
                      <li key={p.id}>
                        <i style={{ background: p.c }} />
                        <span>
                          {p.icon} {p.name}
                        </span>
                        <b>{fmtMoney(p.v)}</b>
                        <em>{Math.round((p.v / (m.spent || 1)) * 100)}%</em>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
              <section className="mn-panel">
                <h3>
                  Last 30 days <small>bars = spent, line = made</small>
                </h3>
                <DayBars days={last30} />
              </section>
            </div>
          </>
        )}

        {tab === "spend" && (
          <>
            <form className="mn-panel mn-form" onSubmit={addSpend}>
              <h3>Add spending</h3>
              <AmountInput value={amount} onChange={setAmount} label="Amount spent in pounds" />
              <div className="mn-cats" role="radiogroup" aria-label="Category">
                {shownCats.map((c) => (
                  <button type="button" key={c} role="radio" aria-checked={cat === c} className={`mn-cat${cat === c ? " on" : ""}`} onClick={() => setCat(c)}>
                    <span aria-hidden="true">{CAT_INFO[c].icon}</span>
                    {catName(c)}
                  </button>
                ))}
              </div>
              <div className="mn-row">
                <label className="cal-field">
                  <span>Day</span>
                  <input type="date" value={day} max={todayKey} onChange={(e) => e.target.value && setDay(e.target.value)} />
                </label>
                <button type="submit" className="mn-primary" disabled={!(parseFloat(amount) > 0)}>
                  Add spending
                </button>
              </div>
              <small className="mn-msg" aria-live="polite">
                {msg || "It also counts as that day's “Spent” in your log, so Total money stays right."}
              </small>
            </form>
            <section className="mn-panel">
              <div className="mn-panel-head">
                <h3>Spending in {monthName}</h3>
                {monthNav}
              </div>
              <div className="mn-filter" role="group" aria-label="Show category">
                <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>
                  All
                </button>
                {SPEND_CATS.filter((c) => m.byCat[c] > 0).map((c) => (
                  <button key={c} className={filter === c ? "on" : ""} onClick={() => setFilter(c)}>
                    {CAT_INFO[c].icon} {catName(c)}
                  </button>
                ))}
              </div>
              {shownRows.length === 0 ? (
                <p className="cal-none">Nothing here yet.</p>
              ) : (
                <div className="mn-list">
                  {shownRows.map((r) => (
                    <div key={`${r.key}-${r.cat}`} className="mn-item">
                      <span>{prettyDay(r.key)}</span>
                      <span>
                        {CAT_INFO[r.cat].icon} {catName(r.cat)}
                      </span>
                      <b>{fmtMoney(r.v)}</b>
                      <button className="np-tab-x" onClick={() => actions.removeSpend(r.key, r.cat)} aria-label={`Remove ${catName(r.cat)} on ${prettyDay(r.key)}`} title="Remove (also takes it off that day's Spent)">
                        ×
                      </button>
                    </div>
                  ))}
                  <div className="mn-item mn-total">
                    <span>Total</span>
                    <span />
                    <b>{fmtMoney(r2(shownRows.reduce((a, r) => a + r.v, 0)))}</b>
                    <span />
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {tab === "income" && (
          <>
            <form className="mn-panel mn-form" onSubmit={addIncome}>
              <h3>Add money made</h3>
              <AmountInput value={inAmount} onChange={setInAmount} label="Amount made in pounds" />
              <div className="mn-row">
                <label className="cal-field">
                  <span>Day</span>
                  <input type="date" value={inDay} max={todayKey} onChange={(e) => e.target.value && setInDay(e.target.value)} />
                </label>
                <button type="submit" className="mn-primary" disabled={!(parseFloat(inAmount) > 0)}>
                  Add income
                </button>
              </div>
              <small className="mn-msg" aria-live="polite">
                {inMsg || "It is added to that day's “Money made” in your log."}
              </small>
            </form>
            <section className="mn-panel">
              <div className="mn-panel-head">
                <h3>Income in {monthName}</h3>
                {monthNav}
              </div>
              {m.incomeRows.length === 0 ? (
                <p className="cal-none">No money made logged this month.</p>
              ) : (
                <div className="mn-list">
                  {m.incomeRows.map((r) => (
                    <div key={r.key} className="mn-item">
                      <span>{prettyDay(r.key)}</span>
                      <span>Money made</span>
                      <b>{fmtMoney(r.v)}</b>
                      <button className="np-tab-x" onClick={() => actions.clearIncome(r.key)} aria-label={`Remove money made on ${prettyDay(r.key)}`} title="Remove this day's money made">
                        ×
                      </button>
                    </div>
                  ))}
                  <div className="mn-item mn-total">
                    <span>Total</span>
                    <span />
                    <b>{fmtMoney(m.made)}</b>
                    <span />
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {tab === "budgets" && (
          <>
            {monthNav}
            <section className="mn-panel">
              <h3>Monthly budget</h3>
              <BudgetInput label="All spending" value={prefs.budget} onChange={(v) => setPrefs({ budget: v })} />
              {prefs.budget ? <Meter label={monthName} used={m.spent} limit={prefs.budget} /> : <p className="cal-none">Set a monthly budget to see how much is left.</p>}
              {prefs.budget > 0 && offset === 0 && m.spent < prefs.budget && (
                <p className="mn-tip">
                  You can spend about <b>{fmtMoney(r2((prefs.budget - m.spent) / Math.max(1, m.daysLeft)))}</b> a day for the {m.daysLeft} day{m.daysLeft === 1 ? "" : "s"} left this month.
                </p>
              )}
            </section>
            <section className="mn-panel">
              <h3>Budget per category</h3>
              <div className="mn-budgets">
                {shownCats.map((c) => (
                  <div key={c} className="mn-budget">
                    <BudgetInput
                      label={`${CAT_INFO[c].icon} ${catName(c)}`}
                      value={prefs.budgets?.[c] ?? null}
                      onChange={(v) => {
                        const budgets = { ...(prefs.budgets || {}) };
                        if (v) budgets[c] = v;
                        else delete budgets[c];
                        setPrefs({ budgets });
                      }}
                    />
                    {prefs.budgets?.[c] ? <Meter label="Used" used={m.byCat[c]} limit={prefs.budgets[c]} /> : <small className="cal-none">Spent {fmtMoney(r2(m.byCat[c]))} · no budget</small>}
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === "goals" && (
          <div className="mn-goals-grid">
            <p className="cal-none mn-wide">Progress is your Total money ({fmtMoney(r2(balance))}).</p>
            {goals.map((g) => (
              <GoalCard key={g.id} g={g} balance={balance} onDelete={() => actions.setGoals(goals.filter((x) => x.id !== g.id))} />
            ))}
            {goals.length < MAX_GOALS ? (
              <form className="mn-goal mn-goal-add" onSubmit={addGoal}>
                <b>New goal</b>
                <label className="cal-field">
                  <span>Goal</span>
                  <input value={gName} maxLength={40} placeholder="e.g. New laptop" onChange={(e) => setGName(e.target.value)} />
                </label>
                <label className="cal-field">
                  <span>Target (£)</span>
                  <input type="number" step="0.01" min="0.01" inputMode="decimal" value={gTarget} placeholder="500" onChange={(e) => setGTarget(e.target.value)} />
                </label>
                <label className="cal-field">
                  <span>By (optional)</span>
                  <input type="date" value={gBy} min={todayKey} onChange={(e) => setGBy(e.target.value)} />
                </label>
                <button type="submit" className="mn-primary" disabled={!(parseFloat(gTarget) > 0)}>
                  Add goal
                </button>
              </form>
            ) : (
              <p className="cal-none">You have {MAX_GOALS} goals (the most).</p>
            )}
          </div>
        )}

        {tab === "custom" && (
          <section className="mn-panel">
            <h3>Your categories</h3>
            <p className="cal-none">Rename them, hide the ones you never use, and pick the one that is chosen first.</p>
            <div className="mn-custom">
              {SPEND_CATS.map((c) => {
                const hidden = prefs.hidden?.includes(c);
                return (
                  <div key={c} className={`mn-custom-row${hidden ? " off" : ""}`}>
                    <span className="mn-custom-icon" aria-hidden="true">
                      {CAT_INFO[c].icon}
                    </span>
                    <input
                      key={prefs.names?.[c] || ""}
                      defaultValue={prefs.names?.[c] || ""}
                      placeholder={CAT_INFO[c].name}
                      maxLength={CAT_NAME_MAX}
                      aria-label={`Name for ${CAT_INFO[c].name}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v === (prefs.names?.[c] || "")) return;
                        const names = { ...(prefs.names || {}) };
                        if (v) names[c] = v;
                        else delete names[c];
                        setPrefs({ names });
                      }}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                    <button className={`mn-chip${prefs.def === c ? " on" : ""}`} disabled={hidden} onClick={() => setPrefs({ def: c })} title="Chosen first when you add spending">
                      {prefs.def === c ? "Default" : "Make default"}
                    </button>
                    <button
                      className={`mn-chip${hidden ? "" : " on"}`}
                      disabled={!hidden && shownCats.length === 1}
                      onClick={() => {
                        const next = hidden ? prefs.hidden.filter((x) => x !== c) : [...(prefs.hidden || []), c];
                        const def = next.includes(prefs.def) ? SPEND_CATS.find((x) => !next.includes(x)) : prefs.def;
                        setPrefs({ hidden: next, def });
                      }}
                    >
                      {hidden ? "Hidden" : "Shown"}
                    </button>
                  </div>
                );
              })}
            </div>
            <button className="cal-small mn-reset" onClick={() => actions.setMoneyPrefs({ ...prefs, names: {}, hidden: [], def: "food" })}>
              Reset names and categories
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
