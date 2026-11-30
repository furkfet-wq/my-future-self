import { test } from "node:test";
import assert from "node:assert/strict";
import { LINES, TIERS, linesFor, allTrophies, findTrophy, trophyStats, earnedNow, lineProgress } from "./trophies.js";
import { shiftKey } from "./week.js";
import { MAIN } from "./prayer.js";

const START = "2025-01-01";
const TODAY = "2030-01-01";
const day = (i) => shiftKey(START, i);
const base = () => ({ habits: [{ id: "h1", name: "Read" }], checks: {}, logs: {}, salah: {}, startBalance: 0, reviews: {}, spending: {}, goals: [], reminders: {}, stickies: [] });

// A state that has exactly `n` of the thing the line counts (and a balance to go with it).
const BUILD = {
  habits: (n) => {
    const s = base();
    s.habits = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
    for (let i = 0; i < n; i++) s.checks[day(Math.floor(i / 2) * 2)] = { ...(s.checks[day(Math.floor(i / 2) * 2)] || {}), [i % 2 ? "b" : "a"]: true };
    return { s };
  },
  perfect: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.checks[day(i * 2)] = { h1: true }; // every other day: no runs
    return { s };
  },
  streak: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.checks[day(i)] = { h1: true };
    return { s };
  },
  builder: (n) => {
    const s = base();
    s.habits = Array.from({ length: n }, (_, i) => ({ id: `h${i}`, name: `H${i}` }));
    return { s };
  },
  logger: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.logs[day(i)] = { feel: 7 };
    return { s };
  },
  review: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.reviews[day(i * 7)] = "Sleep earlier";
    return { s };
  },
  tracker: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.spending[day(i)] = { food: 1 };
    return { s };
  },
  earner: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.logs[day(i)] = { money: 5 };
    return { s };
  },
  saver: (n) => ({ s: base(), balance: n }),
  goals: (n) => {
    const s = base();
    s.goals = Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: "", target: 10, by: "" }));
    s.goals.push({ id: "far", name: "", target: 1e9, by: "" }); // not reached
    return { s, balance: 100 };
  },
  planner: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) (s.reminders[day(Math.floor(i / 3))] ||= []).push({ id: `r${i}`, name: "", text: "", time: "" });
    return { s };
  },
  notes: (n) => {
    const s = base();
    s.stickies = Array.from({ length: n }, (_, i) => ({ id: `s${i}` }));
    return { s };
  },
  salah: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.salah[day(i * 2)] = Object.fromEntries(MAIN.map((p) => [p, true]));
    return { s };
  },
  steadfast: (n) => {
    const s = base();
    for (let i = 0; i < n; i++) s.salah[day(i)] = Object.fromEntries(MAIN.map((p) => [p, true]));
    return { s };
  },
};

const earned = (line, n) => {
  const { s, balance = 0 } = BUILD[line.id](n);
  return new Set(earnedNow(trophyStats(s, balance, TODAY), true).filter((id) => id.startsWith(`${line.id}-`)));
};

test("at least 10 lines without Muslim mode, every line has its own test, tiers climb", () => {
  assert.ok(linesFor(false).length >= 10, "10 lines or more");
  assert.equal(new Set(LINES.map((l) => l.id)).size, LINES.length, "line ids are unique");
  assert.equal(new Set(LINES.map((l) => l.name)).size, LINES.length, "line names are unique");
  for (const l of LINES) {
    assert.ok(BUILD[l.id], `a test state for ${l.id}`);
    assert.ok(l.tiers.length >= 3 && l.tiers.length <= TIERS.length, `${l.id}: 3 to ${TIERS.length} tiers`);
    for (let i = 1; i < l.tiers.length; i++) assert.ok(l.tiers[i] > l.tiers[i - 1], `${l.id}: tiers go up`);
  }
  assert.equal(allTrophies(false).some((t) => t.muslim), false, "salah lines hidden without Muslim mode");
  assert.equal(findTrophy("habits-3").name, "Habit Hero · Gold");
});

for (const line of LINES) {
  test(`${line.name} (${line.id}): every tier unlocks at its number, not one below`, () => {
    assert.equal(earned(line, 0).size, 0, "nothing at zero");
    line.tiers.forEach((n, i) => {
      const at = earned(line, n);
      assert.ok(at.has(`${line.id}-${i + 1}`), `${line.tiers[i]} -> tier ${i + 1} (${TIERS[i]})`);
      assert.equal(at.size, i + 1, `exactly ${i + 1} tiers at ${n}`);
      const below = earned(line, n - 1);
      assert.equal(below.has(`${line.id}-${i + 1}`), false, `${n - 1} is not enough for tier ${i + 1}`);
    });
  });
}

test("a perfect-day streak is not broken by today still being unfinished", () => {
  const s = base();
  const today = day(10);
  for (let i = 3; i < 10; i++) s.checks[day(i)] = { h1: true }; // 7 days up to yesterday
  assert.equal(trophyStats(s, 0, today).bestStreak, 7);
});

test("progress to the next tier", () => {
  const habits = LINES.find((l) => l.id === "habits");
  const { s } = BUILD.habits(75);
  const p = lineProgress(habits, trophyStats(s, 0, TODAY));
  assert.deepEqual([p.value, p.reached, p.next, p.nextTier, Math.round(p.pct)], [75, 2, 100, "Gold", 50]);
  const done = lineProgress(habits, { ticks: 99999 });
  assert.deepEqual([done.next, done.pct], [null, 100]);
});

test("every trophy id is kept by the server's save rules (and they all fit its limit)", async () => {
  const { cleanDoc } = await import("../../shared/doc.js");
  const all = allTrophies(true);
  assert.ok(all.length <= 100, `${all.length} trophies, the server keeps up to 100`);
  assert.equal(new Set(all.map((t) => t.id)).size, all.length, "ids are unique");
  const map = Object.fromEntries(all.map((t) => [t.id, "2026-11-30"]));
  assert.deepEqual(cleanDoc({ state: { habits: [], trophies: map } }).state.trophies, map);
  // junk is dropped
  assert.deepEqual(cleanDoc({ state: { habits: [], trophies: { "habits-1": "today", "<b>": "2026-11-30", "saver-1": "2026-11-30" } } }).state.trophies, { "saver-1": "2026-11-30" });
});

test("every trophy has a name, a goal text and a tier name", () => {
  for (const t of allTrophies(true)) {
    assert.ok(t.name && t.desc && t.tierName && t.icon, t.id);
    assert.match(t.name, new RegExp(`· ${t.tierName}$`));
  }
});

test("a negative balance or missing parts never crash the stats", () => {
  const s = trophyStats({ habits: [], checks: {}, logs: {} }, -50, TODAY);
  assert.equal(s.balance, -50);
  assert.deepEqual(earnedNow(s, true), []);
  assert.equal(trophyStats({ habits: [], checks: {}, logs: {} }, NaN, TODAY).balance, 0);
});
