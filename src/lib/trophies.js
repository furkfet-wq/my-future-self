import { dayStats, shiftKey } from "./week.js";
import { MAIN } from "./prayer.js";

/* Achievements in LINES: each line is about one thing (ticking habits, logging days, saving money…) and climbs
   through tiers, Bronze up to Legend. Every tier is earned once (saved with its day) and never taken away. */
export const TIERS = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Master", "Legend"];

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const money = (n) => `£${n.toLocaleString("en-GB")}`;

export const LINES = [
  { id: "habits", name: "Habit Hero", icon: "✅", about: "Tick habits", stat: "ticks", tiers: [1, 50, 100, 250, 500, 1000, 2500], goal: (n) => `Tick ${plural(n, "habit")}` },
  { id: "perfect", name: "Perfectionist", icon: "⭐", about: "Days where every habit is done", stat: "perfectDays", tiers: [1, 5, 10, 25, 50, 100, 200], goal: (n) => `Have ${plural(n, "perfect day")}` },
  { id: "streak", name: "On Fire", icon: "🔥", about: "Perfect days in a row", stat: "bestStreak", tiers: [3, 7, 14, 30, 60, 100, 365], goal: (n) => `${n} perfect days in a row` },
  { id: "builder", name: "Habit Builder", icon: "🧱", about: "Habits on your list", stat: "habits", tiers: [3, 5, 8, 12, 20], goal: (n) => `Have ${plural(n, "habit")} on your list` },
  { id: "logger", name: "Self-Aware", icon: "📝", about: "Days you logged (feel, money, focus…)", stat: "loggedDays", tiers: [1, 7, 30, 60, 100, 200, 365], goal: (n) => `Log ${plural(n, "day")}` },
  { id: "review", name: "Reflector", icon: "🪞", about: "Weekly review notes", stat: "reviews", tiers: [1, 4, 12, 26, 52], goal: (n) => `Write ${plural(n, "weekly review note")}` },
  { id: "tracker", name: "Money Tracker", icon: "🧾", about: "Days with spending sorted by category", stat: "spendDays", tiers: [1, 7, 30, 100, 200], goal: (n) => `Sort spending on ${plural(n, "day")}` },
  { id: "earner", name: "Earner", icon: "💼", about: "Days you made money", stat: "incomeDays", tiers: [1, 10, 30, 100, 250], goal: (n) => `Make money on ${plural(n, "day")}` },
  { id: "saver", name: "Saver", icon: "💷", about: "Total money", stat: "balance", tiers: [100, 500, 1000, 2500, 5000, 10000, 25000], goal: (n) => `Reach ${money(n)} total money` },
  { id: "goals", name: "Goal Getter", icon: "🎯", about: "Savings goals reached", stat: "goalsReached", tiers: [1, 2, 3, 5, 10], goal: (n) => `Reach ${plural(n, "savings goal")}` },
  { id: "planner", name: "Planner", icon: "📅", about: "Calendar reminders made", stat: "reminders", tiers: [1, 10, 25, 50, 100], goal: (n) => `Make ${plural(n, "reminder")}` },
  { id: "notes", name: "Note Taker", icon: "🗒️", about: "Sticky notes on your page", stat: "stickies", tiers: [1, 3, 5, 10, 20], goal: (n) => `Have ${plural(n, "sticky note")}` },
  { id: "salah", name: "Salah Keeper", icon: "🕌", about: "Days with all 5 salah", stat: "salahDays", tiers: [1, 7, 30, 100, 200, 365], goal: (n) => `Pray all 5 salah on ${plural(n, "day")}`, muslim: true },
  { id: "steadfast", name: "Steadfast", icon: "🌙", about: "All 5 salah, days in a row", stat: "bestSalah", tiers: [3, 7, 14, 30, 100, 365], goal: (n) => `All 5 salah, ${n} days in a row`, muslim: true },
];

export const linesFor = (muslim) => LINES.filter((l) => muslim || !l.muslim);

// every tier of every line as one trophy: id "habits-3" = Habit Hero, tier 3 (Gold)
export function allTrophies(muslim = true) {
  const out = [];
  for (const l of linesFor(muslim))
    l.tiers.forEach((n, i) =>
      out.push({ id: `${l.id}-${i + 1}`, line: l.id, tier: i + 1, tierName: TIERS[i], icon: l.icon, name: `${l.name} · ${TIERS[i]}`, desc: l.goal(n), target: n, muslim: !!l.muslim })
    );
  return out;
}
export const findTrophy = (id) => allTrophies(true).find((t) => t.id === id) || null;

// Everything the trophies look at, worked out once.
export function trophyStats(state, balance, todayKey) {
  const checks = state.checks || {};
  const ticks = Object.values(checks).reduce((n, d) => n + Object.keys(d).length, 0);
  let perfectDays = 0;
  let bestStreak = 0;
  let run = 0;
  let firstKey = Object.keys(checks).sort()[0];
  for (let k = firstKey, g = 0; k && k <= todayKey && g < 4000; k = shiftKey(k, 1), g++) {
    const s = dayStats(state, k);
    if (s.total && s.done === s.total) {
      perfectDays++;
      run++;
      bestStreak = Math.max(bestStreak, run);
    } else if (k !== todayKey) run = 0; // today not finished yet does not break a run
  }
  let salahDays = 0;
  let bestSalah = 0;
  let srun = 0;
  firstKey = Object.keys(state.salah || {}).sort()[0];
  for (let k = firstKey, g = 0; k && k <= todayKey && g < 4000; k = shiftKey(k, 1), g++) {
    if (MAIN.every((id) => state.salah?.[k]?.[id])) {
      salahDays++;
      srun++;
      bestSalah = Math.max(bestSalah, srun);
    } else if (k !== todayKey) srun = 0;
  }
  return {
    ticks,
    perfectDays,
    bestStreak,
    salahDays,
    bestSalah,
    habits: (state.habits || []).length,
    loggedDays: Object.keys(state.logs || {}).length,
    reviews: Object.values(state.reviews || {}).filter((t) => t && t.trim()).length,
    spendDays: Object.keys(state.spending || {}).length,
    incomeDays: Object.values(state.logs || {}).filter((l) => Number.isFinite(l.money) && l.money > 0).length,
    balance: Number.isFinite(balance) ? balance : 0,
    goalsReached: (state.goals || []).filter((g) => balance >= g.target).length,
    reminders: Object.values(state.reminders || {}).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0),
    stickies: (state.stickies || []).length,
  };
}

// ids of every tier reached right now
export function earnedNow(stats, muslim) {
  return allTrophies(muslim)
    .filter((t) => stats[LINES.find((l) => l.id === t.line).stat] >= t.target)
    .map((t) => t.id);
}

// where a line stands: current number, tiers reached, the next target
export function lineProgress(line, stats) {
  const value = stats[line.stat] || 0;
  const reached = line.tiers.filter((n) => value >= n).length;
  const next = line.tiers[reached];
  const prev = reached ? line.tiers[reached - 1] : 0;
  return { value, reached, next: next ?? null, nextTier: next != null ? TIERS[reached] : null, pct: next == null ? 100 : Math.max(0, Math.min(100, ((value - prev) / (next - prev)) * 100)) };
}
