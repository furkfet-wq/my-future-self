import { useEffect, useMemo } from "react";
import { linesFor, lineProgress, TIERS } from "../lib/trophies.js";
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

/* A medal: metal disc (bronze, silver, gold… by tier) with the line's icon; locked ones are dark with a lock. */
export function Medal({ icon, locked = false, size = 84, tier = 0 }) {
  return (
    <span className={`tr-medal t${tier}${locked ? " locked" : ""}`} style={{ "--s": `${size}px` }} aria-hidden="true">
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
        <Medal icon={one ? item.t.icon : "🏆"} size={78} tier={one ? item.t.tier : 3} />
        <div className="tr-toast-text">
          <span>{one ? `${item.t.tierName} trophy unlocked` : "Trophies unlocked"}</span>
          <b>{one ? item.t.name : item.first ? `You already earned ${item.n} trophies!` : `${item.n} new trophies!`}</b>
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
                    {l.icon}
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
                        <Medal icon={l.icon} locked={!day} size={52} tier={i + 1} />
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
