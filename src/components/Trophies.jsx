import { useEffect, useMemo } from "react";
import { linesFor, lineProgress, TIERS } from "../lib/trophies.js";
import "./surprise.css";

const prettyDay = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

// sparks: a few small pieces, fixed spread (same every time, so nothing jumps between renders)
const PIECES = Array.from({ length: 12 }, (_, i) => ({
  a: i * 30 + (i % 2) * 12,
  d: 34 + ((i * 23) % 26),
  r: ((i * 97) % 360) - 180,
  delay: (i % 4) * 0.03,
  w: i % 3 === 0 ? 6 : 4,
}));

/* Line-art icons (one per trophy line), drawn as strokes so they can draw themselves in. */
const C = "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0"; // circle r9
export const ICONS = {
  habits: [C, "M7.5 12.5l3 3 6-6.5"],
  perfect: ["M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z"],
  streak: ["M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 2 1.2 3 2.5 3.5C11.3 9 11 6 12 3z"],
  builder: ["M3 6.5h18v11H3z", "M3 12h18M9 6.5V12M15 12v5.5"],
  logger: ["M4 20h4L19 9l-4-4L4 16z", "M13 7l4 4"],
  review: ["M6 4.5h12V21H6z", "M9.5 4.5V3h5v1.5", "M9 15.5l2.5-3 2 1.5 2.5-3.5"],
  tracker: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 8h6M9 12h6M9 16h3"],
  earner: ["M3.5 8h17v11h-17z", "M9 8V5h6v3", "M3.5 13h17"],
  saver: [C, "M14.6 8.4a2.6 2.6 0 0 0-4.6 1.6V16M8.5 12.5h4.5M8.4 16h7.2"],
  goals: [C, "M7 12a5 5 0 1 0 10 0a5 5 0 1 0-10 0", "M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0"],
  planner: ["M4 6h16v14H4z", "M8 3v5M16 3v5M4 10h16", "M8 14h2M14 14h2M8 17h2"],
  notes: ["M5 4h14v10l-6 6H5z", "M13 20v-6h6", "M8.5 8.5h7M8.5 11.5h4"],
  salah: ["M4 20h16", "M7 20v-6a5 5 0 0 1 10 0v6", "M12 9V6", "M10.5 20v-3a1.5 1.5 0 0 1 3 0v3"],
  steadfast: ["M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z", "M17 4.5v3M15.5 6h3"],
  cup: ["M8 4h8v5a4 4 0 0 1-8 0z", "M8 6H5.5a2.5 2.5 0 0 0 2.6 3.6M16 6h2.5a2.5 2.5 0 0 1-2.6 3.6", "M12 13v3.5M8.5 20h7M9.5 20l.6-3.5h3.8l.6 3.5"],
  lock: ["M7 11h10v9H7z", "M9 11V8a3 3 0 0 1 6 0v3"],
};

export function LineIcon({ id, draw = false, size }) {
  const paths = ICONS[id] || ICONS.cup;
  return (
    <svg className={`tr-svg${draw ? " draw" : ""}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {paths.map((d, i) => (
        <path key={i} d={d} pathLength="1" style={{ "--k": i }} />
      ))}
    </svg>
  );
}

/* A medal: metal disc (bronze, silver, gold… by tier) with the line's icon engraved; locked ones are dark with a lock.
   `draw`: the icon draws itself in (pop-up). */
export function Medal({ line, locked = false, size = 84, tier = 0, draw = false }) {
  return (
    <span className={`tr-medal t${tier}${locked ? " locked" : ""}`} style={{ "--s": `${size}px` }} aria-hidden="true">
      <span className="tr-rays" />
      <span className="tr-disc">
        <span className="tr-icon">
          <LineIcon id={locked ? "lock" : line} draw={draw} />
        </span>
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

/* Subscription button (Today card corner, under the trophies): a crown that lifts on hover. It does nothing yet:
   kept for a future "manage subscription" screen. */
export function SubscriptionButton() {
  return (
    <button className="tool-btn sub-btn" aria-label="Subscription, coming soon" title="Subscription · coming soon">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <g className="sub-crown">
          <path d="M4 17.5 3 8l5 4 4-6.5 4 6.5 5-4-1 9.5z" />
          <path d="M4.5 20h15" />
        </g>
        <circle className="sub-gem" cx="12" cy="13.5" r="1.1" />
      </svg>
    </button>
  );
}

/* Pop-up when a trophy is earned: a small pill drops in, the medal pops, its icon draws itself, a ring pulses out
   and a few sparks fly; it leaves after 5 s. Click it to open the trophy shelf.
   `item` = { kind: "one", t } or { kind: "many", n, first }. */
export function TrophyToast({ item, onDone, onOpen }) {
  useEffect(() => {
    const id = setTimeout(onDone, 5000);
    return () => clearTimeout(id);
  }, [item, onDone]);
  const one = item.kind === "one";
  return (
    <div className="tr-toast-wrap" role="status" aria-live="polite">
      <button
        className="tr-toast"
        onClick={() => {
          onOpen();
          onDone();
        }}
        title="Open trophies"
      >
        <span className="tr-toast-medal">
          <span className="tr-ring" aria-hidden="true" />
          <span className="tr-burst" aria-hidden="true">
            {PIECES.map((p, i) => (
              <i key={i} style={{ "--a": `${p.a}deg`, "--d": `${p.d}px`, "--r": `${p.r}deg`, "--delay": `${p.delay}s`, width: p.w }} />
            ))}
          </span>
          <Medal line={one ? item.t.line : "cup"} size={42} tier={one ? item.t.tier : 3} draw />
        </span>
        <span className="tr-toast-text">
          <span>{one ? `${item.t.tierName} trophy` : "Trophies"}</span>
          <b>{one ? item.t.name.split(" · ")[0] : item.first ? `${item.n} already earned` : `${item.n} new trophies`}</b>
        </span>
        <i className="tr-shine" aria-hidden="true" />
        <i className="tr-timer" aria-hidden="true" />
      </button>
    </div>
  );
}

/* The trophy shelf: one row per line (one topic each), its tiers as medals, and how far to the next tier. */
const fmtN = (l, n) => (l.stat === "balance" ? `£${Math.max(0, Math.floor(n)).toLocaleString("en-GB")}` : n.toLocaleString("en-GB"));
export function TrophyShelf({ trophies, stats, muslim, onClose }) {
  const lines = useMemo(() => linesFor(muslim), [muslim]);
  const total = lines.reduce((n, l) => n + l.tiers.length, 0);
  const won = lines.reduce((n, l) => n + l.tiers.filter((_, i) => trophies?.[`${l.id}-${i + 1}`]).length, 0);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);
  const pct = Math.round((won / total) * 100);
  return (
    <div className="cal-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cal tr-shelf" role="dialog" aria-modal="true" aria-label="Trophies">
        <div className="tr-shelf-head">
          <div>
            <h2>Trophies</h2>
            <p>
              {won} of {total} earned · {lines.length} lines, each from Bronze up to Legend
            </p>
          </div>
          <button className="np-icon" onClick={onClose} aria-label="Close trophies" title="Close (Esc)">
            ×
          </button>
        </div>
        <div className="tr-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="tr-lines">
          {lines.map((l, li) => {
            const p = lineProgress(l, stats);
            return (
              <section key={l.id} className={`tr-line${p.reached ? " started" : ""}`} style={{ "--i": li }}>
                <div className="tr-line-head">
                  <span className="tr-line-icon" aria-hidden="true">
                    <LineIcon id={l.id} />
                  </span>
                  <div>
                    <b>{l.name}</b>
                    <small>{l.about}</small>
                  </div>
                  <em>
                    {p.reached}/{l.tiers.length}
                  </em>
                </div>
                <div className="tr-next">
                  <div className="tr-next-bar">
                    <i style={{ width: `${p.pct}%` }} />
                  </div>
                  <small>{p.next == null ? "Every tier earned. Legend!" : `${fmtN(l, p.value)} / ${fmtN(l, p.next)} to ${p.nextTier}`}</small>
                </div>
                <div className="tr-tiers">
                  {l.tiers.map((n, i) => {
                    const id = `${l.id}-${i + 1}`;
                    const day = trophies?.[id];
                    return (
                      <div key={id} className={`tr-tier${day ? " won" : ""}`} title={`${TIERS[i]}: ${l.goal(n)}${day ? ` · earned ${prettyDay(day)}` : ""}`}>
                        <Medal line={l.id} locked={!day} size={52} tier={i + 1} />
                        <span>{TIERS[i]}</span>
                        <small>{fmtN(l, n)}</small>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
