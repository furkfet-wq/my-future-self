import { useEffect, useReducer } from "react";
import { STORAGE_KEY } from "./startup.js";

const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

function seed() {
  return {
    habits: [
      "Wake up before 7:00 AM",
      "Drink 3L of water",
      "Workout",
      "2h deep work",
      "Read 20 pages",
    ].map((name) => ({ id: uid(), name })),
    checks: {},
    logs: {},
    salah: {},
    startBalance: 0,
    notes: null,
    alarms: [],
    reminders: {},
    stickies: [],
    noteTabs: [],
    crosses: {},
    spending: {},
    goals: [],
    reviews: {},
    moneyPrefs: null,
    trophies: {},
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed();
    return clean(JSON.parse(raw));
  } catch {
    return seed();
  }
}

const isMap = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const round2 = (v) => Math.round(v * 100) / 100;

// Keeps only the known fields (used for saved copies and copies from another device).
function clean(s) {
  if (!s || !Array.isArray(s.habits)) return seed();
  return {
    habits: s.habits,
    checks: s.checks || {},
    logs: s.logs || {},
    salah: s.salah || {},
    startBalance: Number.isFinite(s.startBalance) ? s.startBalance : 0,
    notes: s.notes && typeof s.notes === "object" ? s.notes : null,
    alarms: Array.isArray(s.alarms) ? s.alarms : [],
    reminders: s.reminders && typeof s.reminders === "object" && !Array.isArray(s.reminders) ? s.reminders : {},
    stickies: Array.isArray(s.stickies) ? s.stickies : [],
    noteTabs: Array.isArray(s.noteTabs) ? s.noteTabs : [],
    crosses: s.crosses && typeof s.crosses === "object" ? s.crosses : {},
    spending: isMap(s.spending) ? s.spending : {},
    goals: Array.isArray(s.goals) ? s.goals : [],
    reviews: isMap(s.reviews) ? s.reviews : {},
    moneyPrefs: isMap(s.moneyPrefs) ? s.moneyPrefs : null,
    trophies: isMap(s.trophies) ? s.trophies : {},
  };
}

// one day's { id: true } map with `id` set or removed (empty days are dropped)
function setMark(all, key, id, on) {
  const day = { ...((all || {})[key] || {}) };
  if (on) day[id] = true;
  else delete day[id];
  const out = { ...(all || {}) };
  if (Object.keys(day).length) out[key] = day;
  else delete out[key];
  return out;
}

function reducer(state, action) {
  switch (action.type) {
    case "toggle": {
      const { key, id } = action;
      const day = { ...(state.checks[key] || {}) };
      if (day[id]) delete day[id];
      else day[id] = true;
      const checks = { ...state.checks };
      if (Object.keys(day).length) checks[key] = day;
      else delete checks[key];
      return { ...state, checks, crosses: setMark(state.crosses, key, id, false) }; // a tick replaces an X
    }
    case "cross": {
      // right-click: X on / off. An X means nothing (not done, not missed); it replaces a tick.
      const { key, id } = action;
      const on = !state.crosses?.[key]?.[id];
      return { ...state, crosses: setMark(state.crosses, key, id, on), checks: on ? setMark(state.checks, key, id, false) : state.checks };
    }
    case "addHabit": {
      const name = action.name.trim();
      if (!name) return state;
      const since = /^\d{4}-\d{2}$/.test(action.since || "") ? action.since : undefined; // month it was added in (see habits.js)
      return { ...state, habits: [...state.habits, since ? { id: uid(), name, since } : { id: uid(), name }] };
    }
    case "deleteHabit": {
      const checks = {};
      for (const [k, day] of Object.entries(state.checks)) {
        const { [action.id]: _drop, ...rest } = day;
        if (Object.keys(rest).length) checks[k] = rest;
      }
      return { ...state, habits: state.habits.filter((h) => h.id !== action.id), checks };
    }
    case "renameHabit": {
      const name = action.name.trim().slice(0, 60);
      if (!name) return state;
      return { ...state, habits: state.habits.map((h) => (h.id === action.id ? { ...h, name } : h)) };
    }
    case "moveHabit": {
      const { from, to } = action;
      const n = state.habits.length;
      if (from === to || from < 0 || to < 0 || from >= n || to >= n) return state;
      const habits = [...state.habits];
      const [h] = habits.splice(from, 1);
      habits.splice(to, 0, h);
      return { ...state, habits };
    }
    case "setLog": {
      const merged = { ...(state.logs[action.key] || {}), ...action.patch };
      const empty = ["feel", "productive", "energy", "money", "spent", "distracted"].every((f) => merged[f] == null);
      const logs = { ...state.logs };
      if (empty) delete logs[action.key];
      else logs[action.key] = merged;
      return { ...state, logs };
    }
    case "toggleSalah": {
      const { key, id } = action;
      const day = { ...(state.salah?.[key] || {}) };
      if (day[id]) delete day[id];
      else day[id] = true;
      const salah = { ...(state.salah || {}) };
      if (Object.keys(day).length) salah[key] = day;
      else delete salah[key];
      return { ...state, salah };
    }
    case "setNotes":
      return { ...state, notes: action.notes };
    case "setNoteTabs": // the old single note now lives in the tabs
      return { ...state, noteTabs: action.tabs, notes: null };
    // Money window: spending with a category also adds to that day's "spent" log (and removing takes it back off)
    case "addSpend": {
      const { key, cat } = action;
      const amount = round2(action.amount);
      if (!(amount > 0)) return state;
      const day = { ...(state.spending?.[key] || {}) };
      day[cat] = round2((day[cat] || 0) + amount);
      const log = { ...(state.logs[key] || {}) };
      log.spent = round2((Number.isFinite(log.spent) ? log.spent : 0) + amount);
      return { ...state, spending: { ...(state.spending || {}), [key]: day }, logs: { ...state.logs, [key]: log } };
    }
    case "removeSpend": {
      const { key, cat } = action;
      const amount = state.spending?.[key]?.[cat];
      if (!amount) return state;
      const day = { ...state.spending[key] };
      delete day[cat];
      const spending = { ...state.spending };
      if (Object.keys(day).length) spending[key] = day;
      else delete spending[key];
      const logs = { ...state.logs };
      const log = { ...(logs[key] || {}) };
      const left = round2((Number.isFinite(log.spent) ? log.spent : 0) - amount);
      if (left > 0) log.spent = left;
      else delete log.spent;
      if (Object.values(log).some((v) => v != null)) logs[key] = log;
      else delete logs[key];
      return { ...state, spending, logs };
    }
    // Money window: money made goes into that day's "money" log
    case "addIncome": {
      const amount = round2(action.amount);
      if (!(amount > 0)) return state;
      const log = { ...(state.logs[action.key] || {}) };
      log.money = round2((Number.isFinite(log.money) ? log.money : 0) + amount);
      return { ...state, logs: { ...state.logs, [action.key]: log } };
    }
    case "clearIncome": {
      const logs = { ...state.logs };
      const log = { ...(logs[action.key] || {}) };
      delete log.money;
      if (Object.values(log).some((v) => v != null)) logs[action.key] = log;
      else delete logs[action.key];
      return { ...state, logs };
    }
    case "setTrophies": // the app adds newly earned ones; earned ones are never taken away
      return { ...state, trophies: action.trophies };
    case "setMoneyPrefs":
      return { ...state, moneyPrefs: action.prefs };
    case "setGoals":
      return { ...state, goals: action.goals };
    case "setReview": {
      const reviews = { ...(state.reviews || {}) };
      if (action.text.trim()) reviews[action.week] = action.text;
      else delete reviews[action.week];
      return { ...state, reviews };
    }
    case "setStickies":
      return { ...state, stickies: action.stickies };
    case "setReminders":
      return { ...state, reminders: action.reminders };
    case "setAlarms":
      return { ...state, alarms: action.alarms };
    case "replace":
      return clean(action.state);
    case "setStartBalance":
      return { ...state, startBalance: Number.isFinite(action.value) ? action.value : 0 };
    default:
      return state;
  }
}

export function useStore() {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: keep working in memory */
    }
  }, [state]);

  const actions = {
    toggle: (key, id) => dispatch({ type: "toggle", key, id }),
    addHabit: (name, since) => dispatch({ type: "addHabit", name, since }),
    deleteHabit: (id) => dispatch({ type: "deleteHabit", id }),
    renameHabit: (id, name) => dispatch({ type: "renameHabit", id, name }),
    moveHabit: (from, to) => dispatch({ type: "moveHabit", from, to }),
    setLog: (key, patch) => dispatch({ type: "setLog", key, patch }),
    setStartBalance: (value) => dispatch({ type: "setStartBalance", value }),
    toggleSalah: (key, id) => dispatch({ type: "toggleSalah", key, id }),
    replace: (state) => dispatch({ type: "replace", state }),
    setNotes: (notes) => dispatch({ type: "setNotes", notes }),
    setAlarms: (alarms) => dispatch({ type: "setAlarms", alarms }),
    setReminders: (reminders) => dispatch({ type: "setReminders", reminders }),
    setStickies: (stickies) => dispatch({ type: "setStickies", stickies }),
    addSpend: (key, cat, amount) => dispatch({ type: "addSpend", key, cat, amount }),
    removeSpend: (key, cat) => dispatch({ type: "removeSpend", key, cat }),
    setGoals: (goals) => dispatch({ type: "setGoals", goals }),
    addIncome: (key, amount) => dispatch({ type: "addIncome", key, amount }),
    clearIncome: (key) => dispatch({ type: "clearIncome", key }),
    setMoneyPrefs: (prefs) => dispatch({ type: "setMoneyPrefs", prefs }),
    setTrophies: (trophies) => dispatch({ type: "setTrophies", trophies }),
    setReview: (week, text) => dispatch({ type: "setReview", week, text }),
    setNoteTabs: (tabs) => dispatch({ type: "setNoteTabs", tabs }),
    cross: (key, id) => dispatch({ type: "cross", key, id }),
  };
  return [state, actions];
}
