import { useEffect, useMemo, useRef, useState } from "react";
import { dateKey } from "../lib/dates.js";
import { fmtMoney } from "../lib/week.js";
import { QUOTES } from "../lib/picks.js";
import "./surprise.css";

const KEY = "mfs-mystery-v1"; // { date, card, done } (this browser only)

const CHALLENGES = [
  "Do your hardest habit before 12:00 today.",
  "No phone for the first hour after you wake up.",
  "Drink two glasses of water right now.",
  "Tidy one room for 10 minutes.",
  "Go for a 15-minute walk without your phone.",
  "Write down 3 things you are grateful for.",
  "Read 10 pages of a book today.",
  "Do 20 push-ups. Now.",
  "Send a kind message to someone you have not spoken to in a while.",
  "Go to bed 30 minutes earlier tonight.",
  "Finish one task you have been putting off.",
  "Spend £0 today on things you do not need.",
  "Plan tomorrow in 5 minutes before you sleep.",
  "Do 25 minutes of deep work with no breaks.",
  "Stretch for 5 minutes.",
];
const SALAH_CHALLENGES = ["Pray every salah on time today.", "Read one page of the Quran today.", "Make dua for someone else today."];
const TIPS = [
  ["Never miss twice", "Missing one day is an accident. Missing two is the start of a new habit."],
  ["Make it easy to start", "Shrink the habit to 2 minutes. Starting is the hard part."],
  ["Stack it", "Do a new habit straight after one you already do every day."],
  ["Same time, same place", "A fixed cue makes a habit run on autopilot."],
  ["Track it, don't judge it", "A bad day logged is better than a day forgotten."],
  ["Hardest first", "Do the thing you least want to do before anything else."],
  ["Plan the night before", "Decide tomorrow's top task before you sleep."],
  ["One percent", "1% better every day is 37 times better in a year."],
  ["Environment wins", "Put the book on your pillow. Hide the phone in another room."],
  ["Reward yourself", "Tick the box straight away: the small win keeps you going."],
];

// everything the card can show, built from your own data (plus challenges, tips and quotes)
function buildCards(state, stats, muslim) {
  const cards = [];
  if (stats.bestStreak >= 2) cards.push({ kind: "Your record", big: `${stats.bestStreak} days`, text: "Your longest run of perfect days. Can you beat it?" });
  if (stats.perfectDays >= 1) cards.push({ kind: "Your record", big: `${stats.perfectDays}`, text: `perfect day${stats.perfectDays === 1 ? "" : "s"} so far, where you finished every habit.` });
  if (stats.ticks >= 5) cards.push({ kind: "Fun fact", big: stats.ticks.toLocaleString("en-GB"), text: `habits ticked in total. At 15 minutes each, that is about ${Math.round((stats.ticks * 15) / 60)} hours of effort.` });
  if (stats.topHabit) cards.push({ kind: "Fun fact", big: stats.topHabit.name, text: `is your most done habit: ${stats.topHabit.n} times.` });
  if (stats.firstKey) {
    const [y, m, d] = stats.firstKey.split("-").map(Number);
    const days = Math.max(1, Math.round((new Date() - new Date(y, m - 1, d)) / 86400000));
    cards.push({ kind: "Fun fact", big: `${days} day${days === 1 ? "" : "s"}`, text: "since your first tick. Look how far you have come." });
  }
  if (stats.loggedDays >= 3) cards.push({ kind: "Fun fact", big: `${stats.loggedDays}`, text: "days logged. You know yourself better than most people do." });
  if (muslim && stats.salahDays >= 1) cards.push({ kind: "Your record", big: `${stats.salahDays}`, text: `day${stats.salahDays === 1 ? "" : "s"} with all 5 salah prayed. Keep it up.` });
  // the best day for feeling productive
  let best = null;
  for (const [k, log] of Object.entries(state.logs || {})) if (Number.isFinite(log.productive) && (!best || log.productive > best.v)) best = { k, v: log.productive };
  if (best) {
    const [y, m, d] = best.k.split("-").map(Number);
    cards.push({ kind: "Your record", big: `${best.v}/10`, text: `your most productive day: ${new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}.` });
  }
  // your own past words
  const notes = Object.entries(state.reviews || {}).filter(([, t]) => t && t.trim());
  if (notes.length) {
    const [k, t] = notes[Math.floor(Math.random() * notes.length)];
    const [y, m, d] = k.split("-").map(Number);
    cards.push({ kind: "From your past", big: `“${t}”`, text: `You wrote this in the week of ${new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}. Did you do it?`, quote: true });
  }
  if (stats.balance > 0) cards.push({ kind: "Fun fact", big: fmtMoney(Math.round(stats.balance * 100) / 100), text: "is your total money right now. Every pound counts." });
  // always some of these
  const ch = [...CHALLENGES, ...(muslim ? SALAH_CHALLENGES : [])];
  for (let i = 0; i < 3; i++) cards.push({ kind: "Today's challenge", big: ch[Math.floor(Math.random() * ch.length)], text: "Do it today, then tap “I did it”.", challenge: true });
  for (let i = 0; i < 2; i++) {
    const [title, text] = TIPS[Math.floor(Math.random() * TIPS.length)];
    cards.push({ kind: "Tip", big: title, text });
  }
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  cards.push({ kind: "Quote", big: `“${q.text}”`, text: q.author, quote: true });
  return cards;
}

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    return v && v.date === dateKey(new Date()) && v.card ? v : null;
  } catch {
    return null;
  }
}
function save(v) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

function untilMidnight() {
  const n = new Date();
  const ms = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/* Mystery card: face down until you tap it, then it flips over (3D) with a burst and shows something new:
   one of your records, a fun fact from your data, your own past words, a challenge, a tip or a quote.
   One card a day; the next one waits until midnight. */
export default function MysteryCard({ state, stats, muslim, trophyCount = 0, onTrophies }) {
  const [saved, setSaved] = useState(load);
  const [flipping, setFlipping] = useState(false);
  const [, tick] = useState(0);
  const card = useRef(null);
  const pool = useMemo(() => buildCards(state, stats, muslim), [state, stats, muslim]);
  const open = !!saved;

  // a new day: face down again
  useEffect(() => {
    const id = setInterval(() => {
      tick((t) => t + 1);
      if (saved && saved.date !== dateKey(new Date())) setSaved(null);
    }, 30000);
    return () => clearInterval(id);
  }, [saved]);

  function reveal() {
    if (open || flipping) return;
    const last = (() => {
      try {
        return JSON.parse(localStorage.getItem(KEY) || "null")?.card?.kind;
      } catch {
        return null;
      }
    })();
    const choices = pool.filter((c) => c.kind !== last); // never the same kind two days in a row
    const pick = (choices.length ? choices : pool)[Math.floor(Math.random() * (choices.length || pool.length))];
    const v = { date: dateKey(new Date()), card: pick, done: false };
    setFlipping(true);
    save(v);
    setSaved(v);
    setTimeout(() => setFlipping(false), 1300);
  }

  // the card tilts toward the mouse while it is face down
  function tilt(e) {
    if (open || !card.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = card.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    card.current.style.setProperty("--rx", `${(-y * 14).toFixed(2)}deg`);
    card.current.style.setProperty("--ry", `${(x * 18).toFixed(2)}deg`);
    card.current.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`);
    card.current.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
  }
  function untilt() {
    card.current?.style.setProperty("--rx", "0deg");
    card.current?.style.setProperty("--ry", "0deg");
  }

  const c = saved?.card;
  return (
    <aside className="hx hx-verse my" aria-label="Mystery card">
      <p className="hx-label">Mystery card</p>
      <div className={`my-stage${open ? " open" : ""}${flipping ? " flipping" : ""}`}>
        <button
          ref={card}
          className="my-card"
          onClick={reveal}
          onPointerMove={tilt}
          onPointerLeave={untilt}
          aria-label={open ? `${c.kind}: ${c.big}. ${c.text}` : "Mystery card, face down. Tap to reveal today's card."}
          aria-disabled={open}
        >
          <span className="my-face my-front" aria-hidden="true">
            <span className="my-pattern" />
            <span className="my-glare" />
            <span className="my-orbit">
              <i />
              <i />
              <i />
            </span>
            <span className="my-q">?</span>
            <span className="my-tap">Tap to reveal</span>
          </span>
          <span className="my-face my-back">
            {c && (
              <>
                <span className="my-kind">{c.kind}</span>
                <span className={`my-big${c.quote ? " q" : ""}${c.big.length > 28 ? " long" : ""}`}>{c.big}</span>
                <span className="my-text">{c.text}</span>
              </>
            )}
          </span>
        </button>
        <span className="my-burst" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ "--a": `${i * 20}deg`, "--d": `${110 + (i % 3) * 30}px` }} />
          ))}
        </span>
      </div>
      <div className="my-foot">
        {open && c?.challenge && (
          <button
            className={`hx-new my-did${saved.done ? " on" : ""}`}
            onClick={() => {
              const v = { ...saved, done: !saved.done };
              save(v);
              setSaved(v);
            }}
          >
            {saved.done ? "✓ Done, nice!" : "I did it"}
          </button>
        )}
        <small>{open ? `New card in ${untilMidnight()}` : "A new card every day"}</small>
        <button className="my-tro" onClick={onTrophies}>
          🏆 {trophyCount} troph{trophyCount === 1 ? "y" : "ies"}
        </button>
      </div>
    </aside>
  );
}
