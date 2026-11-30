import { useEffect, useMemo, useState } from "react";
import { trophyList } from "../lib/trophies.js";
import "./surprise.css";

const prettyDay = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

// confetti pieces: fixed random-looking spread (same every time, so nothing jumps between renders)
const PIECES = Array.from({ length: 26 }, (_, i) => ({
  a: (i * 137.5) % 360,
  d: 90 + ((i * 53) % 110),
  r: ((i * 97) % 540) - 270,
  delay: (i % 6) * 0.03,
  w: i % 3 === 0 ? 10 : 6,
}));

/* A medal: metallic disc with the trophy's icon; locked ones are dark with a lock. */
export function Medal({ icon, locked = false, size = 84 }) {
  return (
    <span className={`tr-medal${locked ? " locked" : ""}`} style={{ "--s": `${size}px` }} aria-hidden="true">
      <span className="tr-rays" />
      <span className="tr-disc">
        <span className="tr-icon">{locked ? "🔒" : icon}</span>
      </span>
    </span>
  );
}

/* Trophy button (Today card corner): the cup lifts and shines on hover. */
export function TrophyButton({ onClick, count }) {
  return (
    <button className="tool-btn tr-btn" onClick={onClick} aria-label={`Trophies: ${count} earned`} title="Trophies">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <g className="tr-cup">
          <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
          <path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3.6M16 6h2.5a2.5 2.5 0 0 1-2.6 3.6" />
          <path d="M12 13v3.5M8.5 20h7M9.5 20l.6-3.5h3.8l.6 3.5" />
        </g>
        <path className="tr-glint" d="M10.2 6.2v2.2" />
      </svg>
      {count > 0 && <i className="tr-count">{count}</i>}
    </button>
  );
}

/* Pop-up when a trophy is earned: drops in, the medal spins in, confetti bursts, a shine runs across, then it
   leaves by itself after 6 s (or on click). `item` = { kind: "one", t } or { kind: "many", n }. */
export function TrophyToast({ item, onDone, onOpen }) {
  useEffect(() => {
    const id = setTimeout(onDone, 6500);
    return () => clearTimeout(id);
  }, [item, onDone]);
  const one = item.kind === "one";
  return (
    <div className="tr-toast-wrap" role="status" aria-live="polite">
      <div className="tr-toast" onClick={onDone}>
        <div className="tr-burst" aria-hidden="true">
          {PIECES.map((p, i) => (
            <i key={i} style={{ "--a": `${p.a}deg`, "--d": `${p.d}px`, "--r": `${p.r}deg`, "--delay": `${p.delay}s`, width: p.w }} />
          ))}
        </div>
        <Medal icon={one ? item.t.icon : "🏆"} size={78} />
        <div className="tr-toast-text">
          <span>{one ? "Trophy unlocked" : "Trophies unlocked"}</span>
          <b>{one ? item.t.name : `You already earned ${item.n} trophies!`}</b>
          <small>{one ? item.t.desc : "Open the trophy shelf to see them all."}</small>
          <button
            className="tr-see"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
              onDone();
            }}
          >
            See trophies →
          </button>
        </div>
        <i className="tr-shine" aria-hidden="true" />
        <i className="tr-timer" aria-hidden="true" />
      </div>
    </div>
  );
}

/* The trophy shelf: every trophy, earned ones shine (with the day), locked ones wait. */
export function TrophyShelf({ trophies, muslim, onClose }) {
  const list = useMemo(() => trophyList(muslim), [muslim]);
  const won = list.filter((t) => trophies?.[t.id]);
  const [pick, setPick] = useState(null);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  const pct = Math.round((won.length / list.length) * 100);
  return (
    <div className="cal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cal tr-shelf" role="dialog" aria-modal="true" aria-label="Trophies">
        <div className="tr-shelf-head">
          <div>
            <h2>Trophies</h2>
            <p>
              {won.length} of {list.length} earned · keep going, some are hard to get
            </p>
          </div>
          <button className="np-icon" onClick={onClose} aria-label="Close trophies" title="Close (Esc)">
            ×
          </button>
        </div>
        <div className="tr-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="tr-grid">
          {list.map((t, i) => {
            const day = trophies?.[t.id];
            return (
              <button
                key={t.id}
                className={`tr-tile${day ? " won" : ""}${pick === t.id ? " on" : ""}`}
                style={{ "--i": i }}
                onClick={() => setPick(pick === t.id ? null : t.id)}
                aria-label={`${t.name}: ${day ? `earned ${prettyDay(day)}` : `locked. ${t.desc}`}`}
              >
                <Medal icon={t.icon} locked={!day} size={72} />
                <b>{t.name}</b>
                <small>{t.desc}</small>
                <em>{day ? `Earned ${prettyDay(day)}` : "Locked"}</em>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
