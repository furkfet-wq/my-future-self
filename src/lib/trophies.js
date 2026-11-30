import { dayStats, shiftKey } from "./week.js";
import { MAIN } from "./prayer.js";

/* Trophies: hidden achievements. Each one is earned once (saved with its date) and never taken away. */
export const TROPHIES = [
  { id: "first-tick", icon: "👣", name: "First step", desc: "Tick your first habit", test: (s) => s.ticks >= 1 },
  { id: "ticks-50", icon: "🔥", name: "Warming up", desc: "Tick 50 habits", test: (s) => s.ticks >= 50 },
  { id: "ticks-100", icon: "💯", name: "Century", desc: "Tick 100 habits", test: (s) => s.ticks >= 100 },
  { id: "ticks-500", icon: "⚙️", name: "Machine", desc: "Tick 500 habits", test: (s) => s.ticks >= 500 },
  { id: "ticks-1000", icon: "🚀", name: "Unstoppable", desc: "Tick 1,000 habits", test: (s) => s.ticks >= 1000 },
  { id: "perfect-1", icon: "⭐", name: "Perfect day", desc: "Finish every habit in one day", test: (s) => s.perfectDays >= 1 },
  { id: "perfect-10", icon: "🌟", name: "Ten out of ten", desc: "Have 10 perfect days", test: (s) => s.perfectDays >= 10 },
  { id: "streak-3", icon: "🎩", name: "Hat-trick", desc: "3 perfect days in a row", test: (s) => s.bestStreak >= 3 },
  { id: "streak-7", icon: "📅", name: "Full week", desc: "7 perfect days in a row", test: (s) => s.bestStreak >= 7 },
  { id: "streak-30", icon: "🛡️", name: "Iron will", desc: "30 perfect days in a row", test: (s) => s.bestStreak >= 30 },
  { id: "logged-7", icon: "📝", name: "Self-aware", desc: "Log 7 days", test: (s) => s.loggedDays >= 7 },
  { id: "logged-30", icon: "📊", name: "Data nerd", desc: "Log 30 days", test: (s) => s.loggedDays >= 30 },
  { id: "review-1", icon: "🪞", name: "Reflector", desc: "Write a weekly review note", test: (s) => s.reviews >= 1 },
  { id: "review-4", icon: "🧭", name: "On course", desc: "Write 4 weekly review notes", test: (s) => s.reviews >= 4 },
  { id: "spend-1", icon: "🧾", name: "Money tracker", desc: "Add spending with a category", test: (s) => s.spendDays >= 1 },
  { id: "saver-100", icon: "💷", name: "Saver", desc: "Reach £100 total money", test: (s) => s.balance >= 100 },
  { id: "saver-1000", icon: "🏦", name: "Four figures", desc: "Reach £1,000 total money", test: (s) => s.balance >= 1000 },
  { id: "goal-1", icon: "🎯", name: "Goal getter", desc: "Reach a savings goal", test: (s) => s.goalReached },
  { id: "notes-5", icon: "🗒️", name: "Note taker", desc: "Have 5 sticky notes", test: (s) => s.stickies >= 5 },
  { id: "salah-1", icon: "🕌", name: "All five", desc: "Pray all 5 salah in one day", test: (s) => s.salahDays >= 1, muslim: true },
  { id: "salah-7", icon: "🌙", name: "Steadfast", desc: "All 5 salah, 7 days in a row", test: (s) => s.bestSalah >= 7, muslim: true },
];

export const trophyList = (muslim) => TROPHIES.filter((t) => muslim || !t.muslim);

// Everything the trophies (and the mystery card) look at, worked out once.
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
  // most done habit of all time
  const counts = {};
  for (const d of Object.values(checks)) for (const id of Object.keys(d)) counts[id] = (counts[id] || 0) + 1;
  const topId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
  const topHabit = topId ? { name: state.habits.find((h) => h.id === topId)?.name, n: counts[topId] } : null;
  return {
    ticks,
    perfectDays,
    bestStreak,
    salahDays,
    bestSalah,
    loggedDays: Object.keys(state.logs || {}).length,
    reviews: Object.values(state.reviews || {}).filter((t) => t && t.trim()).length,
    spendDays: Object.keys(state.spending || {}).length,
    stickies: (state.stickies || []).length,
    balance,
    goalReached: (state.goals || []).some((g) => balance >= g.target),
    topHabit: topHabit?.name ? topHabit : null,
    firstKey: Object.keys(checks).sort()[0] || null,
  };
}

export function earnedNow(stats, muslim) {
  return trophyList(muslim)
    .filter((t) => t.test(stats))
    .map((t) => t.id);
}
