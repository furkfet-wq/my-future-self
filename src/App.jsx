import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useStore } from "./lib/store.js";
import { dateKey } from "./lib/dates.js";
import { computeStats, totalBalance } from "./lib/stats.js";
import Loader from "./components/Loader.jsx";
import Header from "./components/Header.jsx";
import HabitGrid from "./components/HabitGrid.jsx";
import DailyActions from "./components/DailyActions.jsx";
import {
  DailyProgressBars,
  WeeklyProgressBars,
  DonutStat,
  HabitPerformanceBars,
  MoodLines,
  MoneyChart,
} from "./components/Charts.jsx";
import "./components/charts.css";
import Hero from "./components/Hero.jsx";
import TodayPanel from "./components/TodayPanel.jsx";
import AllDays from "./components/AllDays.jsx";
import { WeekDotLine, WeekRisingBars, WeekStatLine } from "./components/ExtraCharts.jsx";
import { sfx, isMuted, setMuted, onMuteChange } from "./lib/sound.js";
import { loadPrayerTimes, MAIN, SALAH, prayerName } from "./lib/prayer.js";
import { SalahCard, PrayerAlarm, PrayerTimesCard } from "./components/Salah.jsx";
import { SettingsPanel, GearButton, loadSettings, saveSettings, DEFAULT_SETTINGS } from "./components/Settings.jsx";
import Lock from "./components/Lock.jsx";
import { hasPin, clearPin } from "./lib/lock.js";
import { weekData, shiftKey, parseKey, dayStats, streak as perfectStreak, salahStreak } from "./lib/week.js";
import { useCloudSave } from "./lib/sync.js";
import { ClockButton, ClockPanel } from "./components/Clock.jsx";
import { AlarmBanner } from "./components/AlarmBanner.jsx";
import { Notepad, NotepadButton } from "./components/Notepad.jsx";
import { Calculator, CalculatorButton } from "./components/Calculator.jsx";
import { Calendar, CalendarButton } from "./components/Calendar.jsx";
import { StickyNotes, StickyButton, newSticky } from "./components/Sticky.jsx";
import { Money, MoneyButton } from "./components/Money.jsx";
import WeeklyReview, { ReviewButton, WeeklyReviewWindow } from "./components/WeeklyReview.jsx";
import { TrophyButton, TrophyToast, TrophyShelf, SubscriptionButton } from "./components/Trophies.jsx";
import { allTrophies, findTrophy, trophyStats, earnedNow } from "./lib/trophies.js";
import { MAX_STICKIES, cleanDoc } from "../shared/doc.js";
import { dueReminders } from "./lib/reminders.js";
import { ringingCount } from "../shared/doc.js";
import { dueAlarms } from "./lib/clock.js";
import { alarmStart, alarmStop } from "./lib/sound.js";
import Account from "./components/Account.jsx";
import "./components/account.css";

// The angry cube hits the screen: a soft glow where it hit and a smooth, fading page shake.
function ScreenHit() {
  const [hit, setHit] = useState(null);
  useEffect(() => {
    const on = (e) => setHit({ id: Date.now(), x: e.detail?.x ?? innerWidth / 2, y: e.detail?.y ?? innerHeight / 3 });
    window.addEventListener("mfs:screen-hit", on);
    return () => window.removeEventListener("mfs:screen-hit", on);
  }, []);
  return hit ? <Impact key={hit.id} x={hit.x} y={hit.y} onDone={() => setHit(null)} /> : null;
}

function Impact({ x, y, onDone }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      gsap
        .timeline({ onComplete: onDone })
        .fromTo(".im-glow", { opacity: 0.9, scale: 0.4 }, { opacity: 0, scale: 1.6, duration: 0.9, ease: "power2.out" });
      // damped sine shake: strong at first, smoothly settling
      const app = document.querySelector("main.app");
      if (app && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const p = { t: 0 };
        gsap.to(p, {
          t: 1,
          duration: 0.9,
          ease: "none",
          onUpdate: () => {
            const k = Math.pow(1 - p.t, 2.2);
            gsap.set(app, { x: Math.sin(p.t * 34) * 14 * k, y: Math.cos(p.t * 27) * 7 * k });
          },
          onComplete: () => gsap.set(app, { clearProps: "transform" }),
        });
      }
    },
    { scope: ref }
  );
  return (
    <div className="im" ref={ref} aria-hidden="true">
      <div className="im-glow" style={{ left: x, top: y }} />
    </div>
  );
}

// State kept only in this browser (timer, stopwatch, snooze).
function useLocal(key, init) {
  const [v, setV] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") ?? init;
    } catch {
      return init;
    }
  });
  const set = (x) => {
    setV(x);
    try {
      localStorage.setItem(key, JSON.stringify(x));
    } catch {
      /* storage full: keep it in memory */
    }
  };
  return [v, set];
}

function SoundToggle() {
  const [off, setOff] = useState(isMuted());
  useEffect(() => onMuteChange(setOff), []);
  return (
    <button className="snd" onClick={() => setMuted(!off)} aria-pressed={!off} data-sfx="own">
      {off ? "Sound off" : "Sound on"}
    </button>
  );
}

// Whole page turns white for a second, then fades back.
function Flash({ onDone }) {
  const ref = useRef(null);
  useGSAP(
    () => {
      sfx.flash();
      gsap
        .timeline({ onComplete: onDone })
        .to(ref.current, { opacity: 1, duration: 0.18, ease: "power2.out" })
        .to(ref.current, { opacity: 0, duration: 0.8, ease: "power2.inOut" }, "+=1");
    },
    { scope: ref }
  );
  return <div className="flash" ref={ref} aria-hidden="true" />;
}

// Mini copy of a habit grid box for the Habits key: same tick and clock drawings as the grid (HabitGrid.jsx).
function KeyBox({ kind }) {
  return (
    <i className={`hg-key-box${kind === "done" ? " done" : ""}`} aria-hidden="true">
      {kind === "done" && <svg className="tick" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
      {kind === "clock" && (
        <svg className="cross" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="8.5" />
          <path className="cross-hands" d="M12 7.5V12l3 2" />
        </svg>
      )}
    </i>
  );
}

// Graph cards (gid set) get a small × on hover that asks before hiding them; Settings brings them back.
function Card({ id, gid, onHide, title, note, className = "", children }) {
  return (
    <section id={id} className={`card ${className}${gid ? " card-hideable" : ""}`}>
      {gid && onHide && (
        <button className="card-x" onClick={() => onHide(gid, title)} aria-label={`Hide ${title}`} title="Hide this graph">
          ×
        </button>
      )}
      <h2>
        {title}
        {note && <small>{note}</small>}
      </h2>
      {children}
    </section>
  );
}

// Short note at the bottom of the screen (e.g. when a newer copy came from another device).
function SyncToast({ note }) {
  return note ? (
    <div className="sync-toast" role="status" key={note.id}>
      {note.text}
    </div>
  ) : null;
}

export default function App({ user, startVersion, onSignOut, onSignOutEverywhere, onDeleteAccount }) {
  const [state, actions] = useStore();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month0, setMonth0] = useState(now.getMonth());
  const [selectedKey, setSelectedKey] = useState(dateKey(now));
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  // PIN lock: first open = choose a PIN, later opens = enter it; nothing else shows until then
  // PIN lock is optional and off by default: it only shows if a PIN was turned on in Settings.
  const [locked, setLocked] = useState(hasPin);
  const [pinOn, setPinOn] = useState(hasPin);
  const [pinFlow, setPinFlow] = useState(null); // "setup" | "change" | "remove"

  const [flash, setFlash] = useState(false);
  // one counter per badge, so only the streak that was just completed pops
  const [pulse, setPulse] = useState({ h: 0, s: 0 });
  const celebrateKind = useRef("h");
  const celebrating = useRef(false);
  const [heldStreak, setHeldStreak] = useState(null);

  // Re-render just after midnight so today's highlight, streaks and week charts move to the new day.
  const [, setDayTick] = useState(0);
  useEffect(() => {
    let id;
    const arm = () => {
      const n = new Date();
      const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 2);
      id = setTimeout(() => {
        setDayTick((t) => t + 1);
        arm();
      }, next - n);
    };
    arm();
    return () => clearTimeout(id);
  }, []);

  // Settings (gear in the top-right corner)
  const [settings, setSettings] = useState(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [alarmTest, setAlarmTest] = useState(0);
  const changeSettings = (s) => {
    setSettings(s);
    saveSettings(s);
  };
  const [askHide, setAskHide] = useState(null); // { gid, title }
  const hidden = settings.hiddenGraphs || {};
  const muslim = settings.muslim !== false; // Muslim mode off hides every Islamic part (data is kept)

  // Online saving for the signed-in account (see lib/sync.js)
  const [syncNote, setSyncNote] = useState(null);
  const flushSave = useCloudSave({
    userId: user.id,
    state,
    settings,
    startVersion,
    offline: !!user?.offline,
    onRemote: (doc) => {
      actions.replace(doc.state);
      changeSettings({ ...DEFAULT_SETTINGS, ...doc.settings });
      setSyncNote({ id: Date.now(), text: "Updated from another device" });
    },
  });
  useEffect(() => {
    if (!syncNote) return undefined;
    const id = setTimeout(() => setSyncNote(null), 3500);
    return () => clearTimeout(id);
  }, [syncNote]);
  const hideGraph = (gid, title) => setAskHide({ gid, title });
  const G = (gid) => ({ gid, onHide: hideGraph });

  // Live prayer times (refreshed every 30 minutes, saved copy used when offline)
  const [prayer, setPrayer] = useState({ days: null, error: null, city: null });
  const place = settings.place || null;
  const placeId = place?.cityId || 0;
  useEffect(() => {
    let live = true;
    setPrayer({ days: null, error: null, city: null }); // a new place: never show the old place's times
    const load = () =>
      loadPrayerTimes({ place: placeId ? place : null })
        .then((r) => live && setPrayer({ days: r.days, error: r.error || null, city: r.city || null }))
        .catch((e) => live && setPrayer((p) => ({ ...p, error: e.message })));
    load();
    const id = setInterval(load, 30 * 60 * 1000);
    return () => {
      live = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the chosen city changes
  }, [placeId]);

  const stats = useMemo(() => computeStats(state, year, month0), [state, year, month0]);
  // Salah charts reuse the same month stats, with the prayers as the "habits" and salah ticks as the checks.
  const salahMain = useMemo(
    () => computeStats({ habits: MAIN.map((id) => ({ id, name: prayerName(id) })), checks: state.salah || {}, logs: {}, startBalance: 0 }, year, month0),
    [state.salah, year, month0]
  );
  const salahAll = useMemo(
    () => computeStats({ habits: SALAH.map((p) => ({ id: p.id, name: p.optional ? `${p.name} (optional)` : p.name })), checks: state.salah || {}, logs: {}, startBalance: 0 }, year, month0),
    [state.salah, year, month0]
  );
  const todayKey = dateKey(now);
  const streakDays = useMemo(() => perfectStreak(state, todayKey), [state, todayKey]);
  const salahDays = useMemo(() => salahStreak(state, todayKey), [state, todayKey]);

  // Today goes to 100%: back to the cube, layers spin faster and faster, page flashes white, streak pops.
  function celebrate(kind) {
    if (celebrating.current) return;
    celebrating.current = true;
    celebrateKind.current = kind;
    setHeldStreak({ h: streakDays, s: salahDays }); // show the old numbers until the flash is over
    sfx.complete();
    window.scrollTo({ top: 0, behavior: "smooth" });
    let safety = null;
    const onDone = () => {
      clearTimeout(safety);
      window.removeEventListener("mfs:frenzy-done", onDone);
      setFlash(true);
    };
    window.addEventListener("mfs:frenzy-done", onDone);
    // if the cube cannot answer (no 3D support), carry on anyway so celebrations never get stuck
    safety = setTimeout(onDone, 9000);
    setTimeout(() => {
      sfx.riser(5.2);
      window.dispatchEvent(new Event("mfs:celebrate"));
    }, 900);
  }

  function toggleAndCheck(key, id) {
    const wasDone = !!state.checks[key]?.[id];
    actions.toggle(key, id);
    if (!wasDone && key === dateKey(new Date())) {
      const s = dayStats(state, key);
      if (s.total > 0 && s.done + 1 === s.total) celebrate("h");
    }
  }
  const gridActions = { ...actions, toggle: toggleAndCheck };

  // Same celebration when the last of today's five main prayers gets ticked.
  function toggleSalahAndCheck(key, id) {
    const wasDone = !!state.salah?.[key]?.[id];
    actions.toggleSalah(key, id);
    if (!wasDone && MAIN.includes(id) && key === dateKey(new Date())) {
      const prayed = MAIN.filter((p) => p === id || state.salah?.[key]?.[p]).length;
      if (prayed === MAIN.length) celebrate("s");
    }
  }
  const balance = useMemo(() => totalBalance(state), [state]);

  // Clock: alarms (saved with the account), timer + stopwatch + snooze (this device), checked every second.
  const [clockOpen, setClockOpen] = useState(false);
  const [notepadOpen, setNotepadOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const closeCalc = useCallback(() => setCalcOpen(false), []);
  const [calendarAt, setCalendarAt] = useState(null); // open calendar: the day it opened on ("" = today)
  const closeCalendar = useCallback(() => setCalendarAt(null), []);
  const [freshSticky, setFreshSticky] = useState(null); // the note just made gets the cursor
  const stickies = state.stickies || [];
  // a note pinned to a day shows only on that date; the others stay saved (the notes layer only gets the shown ones)
  const shownStickies = stickies.filter((n) => !n.day || n.day === dateKey(now));
  const setStickies = (list, freshId) => {
    actions.setStickies(list);
    if (freshId) setFreshSticky(freshId);
  };
  const stickiesRef = useRef(stickies);
  stickiesRef.current = stickies;
  // `list` = the notes on screen now; notes pinned to another day are kept from the latest saved list
  // (read through a ref, so a late call from a note that just left the screen can never drop them)
  const setShownStickies = (list, freshId) => {
    const today = dateKey(new Date());
    const ids = new Set(list.map((n) => n.id));
    const hidden = stickiesRef.current.filter((n) => n.day && n.day !== today && !ids.has(n.id));
    setStickies([...hidden, ...list], freshId);
  };
  // weekly review card: Sundays (add #review to the address to see it on any day)
  const reviewPreview = typeof location !== "undefined" && location.hash === "#review";
  const [reviewOpen, setReviewOpen] = useState(false);
  const closeReview = useCallback(() => setReviewOpen(false), []);
  // Trophies: checked whenever the data changes; a new one pops up (one at a time) and is saved with its day
  const tStats = useMemo(() => trophyStats(state, balance, dateKey(now)), [state, balance, dateKey(now)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [toast, setToast] = useState(null); // only the latest trophy pop-up shows (a new one replaces it)
  const [shelfOpen, setShelfOpen] = useState(false);
  const closeShelf = useCallback(() => setShelfOpen(false), []);
  const nextToast = useCallback(() => setToast(null), []);
  const trophyCount = useMemo(() => {
    const ids = new Set(allTrophies(muslim).map((t) => t.id));
    return Object.keys(state.trophies || {}).filter((id) => ids.has(id)).length;
  }, [state.trophies, muslim]);
  useEffect(() => {
    if (!ready) return;
    const known = new Set(allTrophies(true).map((t) => t.id));
    const all = state.trophies || {};
    // keep only today's trophy ids (ids from older versions of the app are dropped)
    const have = Object.fromEntries(Object.entries(all).filter(([id]) => known.has(id)));
    const stale = Object.keys(all).length !== Object.keys(have).length;
    const fresh = earnedNow(tStats, muslim).filter((id) => !have[id]);
    if (!fresh.length) {
      if (stale) actions.setTrophies(have);
      return;
    }
    const day = dateKey(new Date());
    actions.setTrophies({ ...have, ...Object.fromEntries(fresh.map((id) => [id, day])) });
    // several at once (first time, a restored backup…): one pop-up for all of them instead of a long queue
    const first = !Object.keys(have).length;
    if (fresh.length > 3 || (first && fresh.length > 2)) setToast({ kind: "many", n: fresh.length, first, key: `many-${Date.now()}` });
    else {
      // the highest new tier is the one shown
      const best = fresh.map(findTrophy).sort((a, b) => b.tier - a.tier)[0];
      setToast({ kind: "one", t: best, key: `${best.id}-${Date.now()}` });
    }
    sfx.complete();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the numbers change
  }, [tStats, muslim, ready]);
  const [moneyOpen, setMoneyOpen] = useState(false);
  const closeMoney = useCallback(() => setMoneyOpen(false), []);
  const [timer, setTimer] = useLocal("mfs-timer-v1", { endsAt: null, pausedLeft: null, total: 0 });
  const [sw, setSw] = useLocal("mfs-stopwatch-v1", { startedAt: null, banked: 0, laps: [] });
  const [snooze, setSnooze] = useLocal("mfs-snooze-v1", null); // { at, label }
  const [ring, setRing] = useState(null); // { kind: "alarm" | "timer" | "reminder", label, detail }
  const live = useRef({});
  live.current = { alarms: state.alarms || [], reminders: state.reminders || {}, timer, snooze, setAlarms: actions.setAlarms, setTimer, setSnooze };
  useEffect(() => {
    let last = new Date();
    const id = setInterval(() => {
      const now = new Date();
      const L = live.current;
      const due = dueAlarms(L.alarms, last, now); // also catches minutes missed while the tab slept
      const dueRem = dueReminders(L.reminders, last, now);
      last = now;
      if (due.length) {
        setRing({ kind: "alarm", label: due.map((a) => a.label).filter(Boolean).join(", "), detail: `Set for ${[...new Set(due.map((a) => a.time))].join(", ")}` });
        const once = new Set(due.filter((a) => !a.days.length).map((a) => a.id));
        if (once.size) L.setAlarms(L.alarms.map((a) => (once.has(a.id) ? { ...a, on: false } : a)));
      }
      if (dueRem.length) {
        const label = dueRem.map(({ r }) => r.name || "Reminder").join(", ");
        const detail = dueRem.map(({ r }) => r.text.trim()).filter(Boolean).join("  ·  ").slice(0, 300);
        setRing({ kind: "reminder", label, detail });
      }
      if (L.timer.endsAt != null && now.getTime() >= L.timer.endsAt) {
        L.setTimer({ endsAt: null, pausedLeft: null, total: 0 });
        setRing({ kind: "timer", label: L.timer.label || "" });
      }
      if (L.snooze && now.getTime() >= L.snooze.at) {
        L.setSnooze(null);
        setRing({ kind: L.snooze.kind || "alarm", label: L.snooze.label, detail: L.snooze.detail || "" });
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!ring) return undefined;
    alarmStart("ring"); // like the prayer alarm: siren, red blinking page, spinning cube
    return () => alarmStop("ring");
  }, [ring]);

  // Any alarm starts ringing (prayer, clock alarm, timer, reminder): close the windows that cover the cube
  // (notes are already saved) and bring the cube to the middle of the screen.
  useEffect(() => {
    const onAlarm = (e) => {
      if (!e.detail) return;
      setClockOpen(false);
      setCalendarAt(null);
      setNotepadOpen(false);
      requestAnimationFrame(() => document.querySelector(".hero .rk")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    };
    window.addEventListener("mfs:alarm", onAlarm);
    return () => window.removeEventListener("mfs:alarm", onAlarm);
  }, []);

  function shiftMonth(delta) {
    const d = new Date(year, month0 + delta, 1);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
    setSelectedKey(dateKey(d));
  }
  function goToDay(key, scroll = false) {
    const d = parseKey(key);
    setYear(d.getFullYear());
    setMonth0(d.getMonth());
    setSelectedKey(key);
    if (scroll) {
      requestAnimationFrame(() =>
        document.getElementById("habits")?.scrollIntoView({ behavior: "smooth", block: "start" })
      );
    }
  }
  const goToday = () => goToDay(dateKey(new Date()));

  // Keep the selected day inside the viewed month.
  const inMonth = selectedKey.startsWith(`${year}-${String(month0 + 1).padStart(2, "0")}-`);
  const dayKey = inMonth ? selectedKey : dateKey(new Date(year, month0, 1));
  const week = useMemo(() => weekData(state, dayKey), [state, dayKey, todayKey]); // todayKey: future days change at midnight
  const weekLabel = `${week[0].date} ${parseKey(week[0].key).toLocaleDateString("en-GB", { month: "short" })} to ${week[6].date} ${parseKey(week[6].key).toLocaleDateString("en-GB", { month: "short" })}`;

  return (
    <>
      {flash && (
        <Flash
          onDone={() => {
            setFlash(false);
            setHeldStreak(null);
            setPulse((p) => ({ ...p, [celebrateKind.current]: p[celebrateKind.current] + 1 }));
            sfx.pop();
            celebrating.current = false;
          }}
        />
      )}
      {ready && <GearButton onClick={() => setSettingsOpen(true)} /> /* top-right of the page; a second gear sits in the Today card */}
      {ready && (
        <Account
          user={user}
          onSignOut={async () => {
            await flushSave().catch(() => {});
            await onSignOut();
          }}
          onSignOutEverywhere={async () => {
            await flushSave().catch(() => {});
            await onSignOutEverywhere();
          }}
          onDeleteAccount={onDeleteAccount}
        />
      )}
      <SyncToast note={syncNote} />
      {clockOpen && (
        <ClockPanel
          alarms={state.alarms || []}
          onAlarms={actions.setAlarms}
          ringing={ringingCount(state.alarms, state.reminders)}
          timer={timer}
          setTimer={setTimer}
          sw={sw}
          setSw={setSw}
          onClose={() => setClockOpen(false)}
        />
      )}
      {notepadOpen && (
        <Notepad
          // before tabs there was one note: it shows as tab 1 until the first change saves the tabs
          tabs={state.noteTabs?.length ? state.noteTabs : [{ id: "note1", name: "Note 1", doc: state.notes || null }]}
          onTabs={actions.setNoteTabs}
          onClose={() => setNotepadOpen(false)}
        />
      )}
      {calcOpen && <Calculator onClose={closeCalc} />}
      {ready && <StickyNotes notes={shownStickies} onNotes={setShownStickies} freshId={freshSticky} />}
      {calendarAt !== null && <Calendar reminders={state.reminders || {}} onReminders={actions.setReminders} onClose={closeCalendar} startKey={calendarAt || undefined} alarmCount={(state.alarms || []).length} stickies={stickies} />}
      {moneyOpen && <Money state={state} balance={balance} actions={actions} onClose={closeMoney} />}
      {reviewOpen && <WeeklyReviewWindow state={state} muslim={muslim} onReview={actions.setReview} onClose={closeReview} />}
      {shelfOpen && <TrophyShelf trophies={state.trophies || {}} stats={tStats} muslim={muslim} onClose={closeShelf} />}
      {toast && <TrophyToast key={toast.key} item={toast} onDone={nextToast} onOpen={() => setShelfOpen(true)} />}
      {ring && (
        <AlarmBanner
          kind={ring.kind}
          eyebrow={{ alarm: "Alarm", timer: "Timer", reminder: "Reminder" }[ring.kind] || "Alarm"}
          title={ring.label || (ring.kind === "timer" ? "Time's up" : ring.kind === "reminder" ? "Reminder" : "Alarm")}
          detail={ring.detail || (ring.kind === "timer" ? "Your timer has finished." : "")}
          actions={[
            { label: "Stop", onClick: () => setRing(null), primary: true },
            ...(ring.kind === "timer"
              ? []
              : [
                  {
                    label: "Snooze 5 min",
                    onClick: () => {
                      setSnooze({ at: Date.now() + 5 * 60000, label: ring.label, detail: ring.detail || "", kind: ring.kind });
                      setRing(null);
                    },
                  },
                ]),
          ]}
        />
      )}
      <SoundToggle />
      <ScreenHit />
      {settingsOpen && (
        <SettingsPanel
          settings={settings}
          onChange={changeSettings}
          onClose={() => setSettingsOpen(false)}
          startBalance={state.startBalance}
          onStartBalance={actions.setStartBalance}
          getDoc={() => cleanDoc({ state, settings })}
          onRestore={(doc) => {
            actions.replace(doc.state);
            changeSettings({ ...DEFAULT_SETTINGS, ...doc.settings });
            setSyncNote({ id: Date.now(), text: "Backup restored" });
          }}
          pinOn={pinOn}
          onPin={(want) => {
            setSettingsOpen(false);
            setPinFlow(want ? "setup" : "remove");
          }}
          onChangePin={() => {
            setSettingsOpen(false);
            setPinFlow("change");
          }}
          onTestAlarm={() => {
            setSettingsOpen(false);
            setAlarmTest(Date.now());
          }}
        />
      )}
      {ready && muslim && (
        <PrayerAlarm
          state={state}
          prayer={prayer}
          enabled={settings.alarm}
          test={alarmTest}
          onTestEnd={() => setAlarmTest(0)}
          onPrayed={(key, id) => {
            if (!state.salah?.[key]?.[id]) {
              sfx.done();
              toggleSalahAndCheck(key, id);
            }
          }}
        />
      )}
      {locked && <Lock mode="unlock" onDone={() => setLocked(false)} />}
      {pinFlow && (
        <Lock
          mode={pinFlow}
          onDone={() => {
            if (pinFlow === "remove") clearPin();
            setPinOn(hasPin());
            setPinFlow(null);
          }}
          onCancel={() => setPinFlow(null)}
        />
      )}
      {askHide && (
        <div className="st hide-ask">
          <div className="st-back" onClick={() => setAskHide(null)} />
          <div className="st-panel" role="alertdialog" aria-modal="true" aria-label="Hide graph">
            <h2>Hide this graph?</h2>
            <p>Are you sure you want to hide "{askHide.title}"? You can turn it back on in Settings.</p>
            <div className="hide-row">
              <button
                className="hide-yes"
                onClick={() => {
                  changeSettings({ ...settings, hiddenGraphs: { ...hidden, [askHide.gid]: true } });
                  setAskHide(null);
                }}
              >
                Yes, hide it
              </button>
              <button onClick={() => setAskHide(null)}>No</button>
            </div>
          </div>
        </div>
      )}
      {!locked && loading && <Loader onLift={() => setReady(true)} onDone={() => setLoading(false)} />}
      {ready && (
      <main className="app">
        <Hero streak={heldStreak?.h ?? streakDays} salahStreak={heldStreak?.s ?? salahDays} pulse={pulse.h} salahPulse={pulse.s} showVerse={settings.verse} showQuote={settings.quote} muslim={muslim} />

        <TodayPanel
          state={state}
          balance={balance}
          onOpenCalendar={(k) => setCalendarAt(k)}
          muslim={muslim}
          corner={
            <div className="tp-corner">
              <GearButton onClick={() => setSettingsOpen(true)} />
              <MoneyButton onClick={() => setMoneyOpen(true)} />
              <ReviewButton onClick={() => setReviewOpen(true)} />
              <TrophyButton onClick={() => setShelfOpen(true)} count={trophyCount} />
              <SubscriptionButton />
            </div>
          }
          tools={
            <>
              <ClockButton onClick={() => setClockOpen(true)} />
              <NotepadButton onClick={() => setNotepadOpen((o) => !o)} />
              <CalculatorButton onClick={() => setCalcOpen((o) => !o)} />
              <CalendarButton onClick={() => setCalendarAt("")} />
              <StickyButton
                disabled={stickies.length >= MAX_STICKIES}
                onClick={() => {
                  const n = newSticky();
                  setStickies([...stickies, n], n.id);
                }}
              />
            </>
          }
        />

        {(now.getDay() === 0 || reviewPreview) && <WeeklyReview state={state} muslim={muslim} onReview={actions.setReview} />}

        <Header
          year={year}
          month0={month0}
          onPrev={() => shiftMonth(-1)}
          onNext={() => shiftMonth(1)}
          onToday={goToday}
          balance={balance}
        />

        <Card id="habits" title="Habits" note={
          <span className="hg-legend">
            <span className="hg-key"><KeyBox kind="done" /> Done</span>
            <span className="hg-key"><KeyBox kind="clock" /> Working on it</span>
            <span className="hg-key"><KeyBox /> Not done</span>
            <span className="hg-legend-how">Past days can be edited too</span>
          </span>
        } className="card-grid">
          <HabitGrid
            state={state}
            year={year}
            month0={month0}
            selectedKey={dayKey}
            ready={ready}
            actions={gridActions}
            onSelect={setSelectedKey}
          />
        </Card>

        <Card title="Daily actions" note="Pick a day in the grid above to log it">
          <DailyActions
            dayKey={dayKey}
            log={state.logs[dayKey] || {}}
            onChange={(patch) => actions.setLog(dayKey, patch)}
          />
        </Card>

        {muslim && settings.prayerTimes && (
          <PrayerTimesCard
            state={state}
            prayer={prayer}
            alarmOn={settings.alarm}
            place={place}
            onPlace={(p) => {
              const { place: _old, ...rest } = settings;
              changeSettings(p ? { ...rest, place: p } : rest);
            }}
          />
        )}

        {muslim && settings.salahTable && <SalahCard
          state={state}
          prayer={prayer}
          year={year}
          month0={month0}
          selectedKey={dayKey}
          ready={ready}
          onSelect={setSelectedKey}
          onToggle={toggleSalahAndCheck}
        />}

        <div className="wk-head">
          <h2>This week</h2>
          <div className="wk-nav">
            <button onClick={() => goToDay(shiftKey(dayKey, -7))} aria-label="Previous week">‹</button>
            <span>{weekLabel}</span>
            <button onClick={() => goToDay(shiftKey(dayKey, 7))} aria-label="Next week">›</button>
          </div>
        </div>
        <div className="charts">
          {!hidden["wk-dots"] && <Card {...G("wk-dots")} title="Habits done each day" note="% of habits, Monday to Sunday" className="c-half">
            <WeekDotLine data={week} />
          </Card>}
          {!hidden["wk-rise"] && <Card {...G("wk-rise")} title="Rising progress" note="% done per day" className="c-half">
            <WeekRisingBars data={week} />
          </Card>}
          {!hidden["wk-stats"] && <Card {...G("wk-stats")} title="Day stats" note="productivity, feel and money this week" className="c-full">
            <WeekStatLine data={week} wide />
          </Card>}
        </div>

        <div className="wk-head">
          <h2>This month</h2>
        </div>
        <div className="charts">
          {!hidden["m-overall"] && <Card {...G("m-overall")} title="Overall" className="c-donut">
            <DonutStat overall={stats.overall} />
          </Card>}
          {!hidden["m-daily"] && <Card {...G("m-daily")} title="Daily progress" note="% of habits done each day" className="c-daily">
            <DailyProgressBars data={stats.days} />
          </Card>}
          {!hidden["m-weekly"] && <Card {...G("m-weekly")} title="Weekly progress" className="c-weekly">
            <WeeklyProgressBars data={stats.weeks} />
          </Card>}
          {!hidden["m-habits"] && <Card {...G("m-habits")} title="Habit performance" note="% of the month done per habit" className="c-habits">
            <HabitPerformanceBars data={stats.habits} />
          </Card>}
          {!hidden["m-mood"] && <Card {...G("m-mood")} title="Feel and productivity" note="0 to 10" className="c-mood">
            <MoodLines data={stats.mood} />
          </Card>}
          {!hidden["m-money"] && <Card {...G("m-money")} title="Money" note="£ made per day and running total" className="c-money">
            <MoneyChart data={stats.money.daily} balance={balance} monthIncome={stats.money.monthIncome} />
          </Card>}
        </div>

        {muslim && <>
        <div className="wk-head">
          <h2>Salah this month</h2>
        </div>
        <div className="charts">
          {!hidden["s-overall"] && <Card {...G("s-overall")} title="Salah overall" note="5 daily prayers" className="c-donut">
            <DonutStat overall={salahMain.overall} />
          </Card>}
          {!hidden["s-daily"] && <Card {...G("s-daily")} title="Salah each day" note="% of the 5 daily prayers prayed" className="c-daily">
            <DailyProgressBars data={salahMain.days} />
          </Card>}
          {!hidden["s-weekly"] && <Card {...G("s-weekly")} title="Salah each week" note="% of the 5 daily prayers" className="c-weekly">
            <WeeklyProgressBars data={salahMain.weeks} />
          </Card>}
          {!hidden["s-prayers"] && <Card {...G("s-prayers")} title="Prayer by prayer" note="% of the month each prayer was prayed" className="c-habits">
            <HabitPerformanceBars data={salahAll.habits} />
          </Card>}
        </div>
        </>}

        <AllDays state={state} onEdit={(key) => goToDay(key, true)} muslim={muslim} />
      </main>
      )}
    </>
  );
}
