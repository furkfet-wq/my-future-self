import { useEffect, useRef, useState } from "react";
import { evaluate, formatNumber, isOp, press } from "../lib/calc.js";
import "./calculator.css";

const WIN_KEY = "mfs-calc-win-v1";
const W = 300;

/* Calculator button: the keys light up one by one on hover. */
export function CalculatorButton({ onClick }) {
  return (
    <button className="tool-btn calc-btn" onClick={onClick} aria-label="Open calculator" title="Calculator">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
        <path d="M8 6.5h8" />
        <circle className="ck ck1" cx="9" cy="11.5" r="0.9" />
        <circle className="ck ck2" cx="12" cy="11.5" r="0.9" />
        <circle className="ck ck3" cx="15" cy="11.5" r="0.9" />
        <circle className="ck ck4" cx="9" cy="15" r="0.9" />
        <circle className="ck ck5" cx="12" cy="15" r="0.9" />
        <circle className="ck ck6" cx="15" cy="15" r="0.9" />
        <path d="M8.5 18.5h7" />
      </svg>
    </button>
  );
}

// default size = the calculator's old fixed size; it can be made bigger or smaller (keys and numbers grow with it)
const H = 486;
const MIN_W = 240;
const MIN_H = 380;
function loadPos() {
  try {
    const v = JSON.parse(localStorage.getItem(WIN_KEY) || "null");
    if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) return fit({ w: W, h: H, ...v });
  } catch {
    /* ignore */
  }
  return fit({ x: innerWidth - W - 40, y: 90, w: W, h: H });
}
// keep the window on screen and at least the minimum size (older saves have no size: they get the default)
function fit(v) {
  const w = Math.max(MIN_W, Math.min(Number.isFinite(v.w) ? v.w : W, innerWidth));
  const h = Math.max(MIN_H, Math.min(Number.isFinite(v.h) ? v.h : H, innerHeight));
  return { w, h, x: Math.max(0, Math.min(v.x, innerWidth - w)), y: Math.max(0, Math.min(v.y, innerHeight - h)) };
}

const KEYS = [
  ["C", "⌫", "%", "÷"],
  ["7", "8", "9", "×"],
  ["4", "5", "6", "−"],
  ["1", "2", "3", "+"],
  ["±", "0", ".", "="],
];
const LABELS = { C: "Clear", "⌫": "Delete last", "%": "Percent", "÷": "Divide", "×": "Times", "−": "Minus", "+": "Plus", "±": "Plus or minus", "=": "Equals", ".": "Point" };
const FROM_KEYBOARD = { "*": "×", x: "×", X: "×", "/": "÷", "-": "−", "+": "+", Enter: "=", "=": "=", Backspace: "⌫", Delete: "C", ",": ".", ".": ".", "%": "%" };

/* The calculator window: small, black, drag the top bar to move, any edge or corner to resize. Works with the keyboard too. */
export function Calculator({ onClose }) {
  const [pos, setPosState] = useState(loadPos);
  const [s, setS] = useState({ expr: "", done: false, prev: "", err: "" });
  const [copied, setCopied] = useState(false);
  const [flash, setFlash] = useState(null);
  const root = useRef(null);
  const setPos = (v) => {
    const next = fit(v);
    setPosState(next);
    try {
      localStorage.setItem(WIN_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const hit = (key) => {
    setS((cur) => press(cur, key));
    setFlash(key);
    setCopied(false);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // typing in the notepad or any other box belongs to that box
      const t = e.target;
      const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (typing && !root.current?.contains(t)) return;
      if (e.key === "Escape") return onClose();
      const key = /^\d$/.test(e.key) ? e.key : FROM_KEYBOARD[e.key];
      if (!key) return;
      e.preventDefault();
      hit(key);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const onResize = () => setPosState((v) => fit(v));
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  // drag the title bar to move; drag any edge or corner to resize ("n", "se", "w", ... = which sides move)
  function drag(e, mode) {
    if (e.button !== 0) return;
    e.preventDefault();
    const start = { ...pos, px: e.clientX, py: e.clientY };
    const move = (ev) => {
      const dx = ev.clientX - start.px;
      const dy = ev.clientY - start.py;
      if (mode === "move") return setPos({ ...start, x: start.x + dx, y: start.y + dy });
      let { x, y, w, h } = start;
      if (mode.includes("e")) w = Math.min(start.w + dx, innerWidth - start.x);
      if (mode.includes("s")) h = Math.min(start.h + dy, innerHeight - start.y);
      // left / top edges: the opposite side stays put, so stop at the minimum size and at the screen edge
      if (mode.includes("w")) {
        const nx = Math.max(0, Math.min(start.x + dx, start.x + start.w - MIN_W));
        w = start.w + start.x - nx;
        x = nx;
      }
      if (mode.includes("n")) {
        const ny = Math.max(0, Math.min(start.y + dy, start.y + start.h - MIN_H));
        h = start.h + start.y - ny;
        y = ny;
      }
      setPos({ x, y, w, h });
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }

  const preview = !s.done && s.expr && /[+−×÷%]/.test(s.expr.slice(1)) ? evaluate(s.expr) : null;
  const shown = s.expr || "0";

  async function copy() {
    try {
      await navigator.clipboard.writeText(shown.replace(/−/g, "-"));
      setCopied(true);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  }

  return (
    <div className="calc" style={{ left: pos.x, top: pos.y, width: pos.w, height: pos.h }} role="dialog" aria-modal="false" aria-label="Calculator" ref={root}>
      <div className="calc-bar" onPointerDown={(e) => !e.target.closest("button") && drag(e, "move")}>
        <b>Calculator</b>
        <button className="np-icon calc-copy" onClick={copy} aria-label="Copy the number" title="Copy the number">
          {copied ? "✓" : (
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <rect x="8" y="8" width="12" height="12" rx="2" />
              <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
            </svg>
          )}
        </button>
        <button className="np-icon" onClick={onClose} aria-label="Close calculator" title="Close">
          ×
        </button>
      </div>
      <div className="calc-screen" aria-live="polite">
        <div className="calc-prev">{s.err || s.prev || " "}</div>
        <div className={`calc-main${shown.length > 14 ? " small" : ""}`}>{shown}</div>
        <div className="calc-preview">{preview === null ? " " : `= ${formatNumber(preview)}`}</div>
      </div>
      <div className="calc-keys">
        {KEYS.flat().map((k) => (
          <button
            key={k}
            className={`calc-key${isOp(k) ? " op" : ""}${k === "=" ? " eq" : ""}${flash === k ? " hit" : ""}`}
            onClick={() => hit(k)}
            onAnimationEnd={() => setFlash(null)}
            aria-label={LABELS[k] || k}
            title={LABELS[k]}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="np-resize" onPointerDown={(e) => drag(e, "se")} aria-hidden="true" title="Drag to resize" />
      {["n", "s", "e", "w", "ne", "nw", "sw"].map((d) => (
        <div key={d} className={`np-edge np-edge-${d}`} onPointerDown={(e) => drag(e, d)} aria-hidden="true" />
      ))}
    </div>
  );
}
