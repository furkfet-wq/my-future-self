import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, Color } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import { ColourMenu } from "./ColourMenu.jsx";
import { STICKY_COLOURS, MAX_STICKIES, STICKY_MAX_CHARS, NOTE_HIGHLIGHTS } from "../../shared/doc.js";
import { letterLimit } from "../lib/letterLimit.js";
import "./sticky.css";

// Sticky notes, like Windows Sticky Notes: little papers you put anywhere on the page. They stay where you
// leave them (page position, so they scroll with the page) and are saved with the account.
// Kept: new note (+), 7 colours and delete (⋯), close (×), bold / italic / underline / strikethrough / bullets,
// text colour + highlight (like the notepad), drag by the top bar, resize from any edge or corner. Left out: notes list, images, search, sign-in sync screens.

const COLOUR_NAMES = { yellow: "Yellow", green: "Green", pink: "Pink", purple: "Purple", blue: "Blue", gray: "Grey", charcoal: "Charcoal" };
const W = 300;
const H = 300;
const MIN_W = 200;
const MIN_H = 150;
const MAX_SIZE = 900;
// text colours that read well on the light papers (the first = the note's normal ink)
const TEXT_COLOURS = ["", "#c42b1c", "#ca5010", "#986f0b", "#107c10", "#0078d4", "#5c2d91", "#b4009e"];
const TEXT_NAMES = ["Normal", "Red", "Orange", "Gold", "Green", "Blue", "Purple", "Pink"];
const HIGHLIGHT_NAMES = ["Yellow", "Green", "Blue", "Pink", "Orange", "White"];
const MENU_W = 300; // colour menu size (see notepad.css .colm)
const MENU_H = 450;
const SAVE_TEXT_MS = 600; // text is handed to the app 0.6 s after the last key (the app then saves online 2 s later)
const newId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const pageWidth = () => Math.max(document.documentElement.scrollWidth, innerWidth);
const stripPaste = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/\sstyle\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/<img[^>]*>/gi, "");

/* Round button on the Today card: makes a new sticky note. */
export function StickyButton({ onClick, disabled }) {
  return (
    <button
      className="tool-btn stk-btn"
      onClick={onClick}
      disabled={disabled}
      aria-label="New sticky note"
      title={disabled ? `You have ${MAX_STICKIES} sticky notes (the most). Delete one to add another.` : "Sticky note"}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M4.5 4.5h15v10l-5 5h-10z" />
        <path className="stk-fold" d="M19.5 14.5h-5v5" />
        <path className="stk-lines" d="M8 9h8M8 12.5h5" />
      </svg>
    </button>
  );
}

// A new note in the middle of what you can see now (or just below/right of the note it was made from).
export function newSticky(from) {
  const x = from ? from.x + 32 : window.scrollX + innerWidth / 2 - W / 2 + Math.round(Math.random() * 60 - 30);
  const y = from ? from.y + 32 : window.scrollY + Math.max(80, innerHeight / 2 - H / 2) + Math.round(Math.random() * 40 - 20);
  return { id: newId(), x: Math.max(0, Math.min(x, pageWidth() - W)), y: Math.max(0, y), w: W, h: H, color: from?.color || "yellow", doc: { type: "doc", content: [{ type: "paragraph" }] } };
}

const pinLabel = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

function Icon({ d, size = 16 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

function StickyNote({ note, z, fresh, canAdd, onFront, onChange, onAdd, onDelete }) {
  const [box, setBox] = useState(null); // position/size while dragging or resizing (saved when you let go)
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const [pal, setPal] = useState(false); // the colour panel above the format bar
  const [more, setMore] = useState(null); // open colour menu: { kind: "color" | "highlight", pos }
  const [, force] = useState(0);
  const timer = useRef(null);
  const lastSent = useRef(JSON.stringify(note.doc));
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        orderedList: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        link: false,
      }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      letterLimit(STICKY_MAX_CHARS, () => setMsg(`A note can have up to ${STICKY_MAX_CHARS.toLocaleString("en-GB")} letters.`)),
    ],
    content: note.doc,
    autofocus: fresh ? "end" : false,
    editorProps: { transformPastedHTML: stripPaste, attributes: { "aria-label": "Sticky note text", spellcheck: "true" } },
    onUpdate: ({ editor: ed }) => {
      setMsg("");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null; // handed over: nothing left to hand over when the note goes away
        const doc = ed.getJSON();
        lastSent.current = JSON.stringify(doc);
        changeRef.current({ doc });
      }, SAVE_TEXT_MS);
    },
    onTransaction: () => force((n) => n + 1),
  });

  // hand over typing still waiting when the note goes away
  useEffect(
    () => () => {
      if (timer.current && editor && !editor.isDestroyed) {
        clearTimeout(timer.current);
        changeRef.current({ doc: editor.getJSON() });
      }
    },
    [editor]
  );

  // a newer copy from another device: show it unless you are typing in this note right now
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const incoming = JSON.stringify(note.doc);
    if (incoming !== lastSent.current && incoming !== JSON.stringify(editor.getJSON())) {
      editor.commands.setContent(note.doc, { emitUpdate: false });
      lastSent.current = incoming;
    }
  }, [note.doc, editor]);

  // drag the top bar to move; drag any edge or corner to resize ("n", "se", "w", ... = which sides move); saved once, when you let go
  function drag(e, mode) {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    onFront();
    const start = { px: e.pageX, py: e.pageY, x: note.x, y: note.y, w: note.w, h: note.h };
    let cur = start;
    const move = (ev) => {
      const dx = ev.pageX - start.px;
      const dy = ev.pageY - start.py;
      if (mode === "move") {
        cur = { ...start, x: Math.max(0, Math.min(start.x + dx, pageWidth() - start.w)), y: Math.max(0, start.y + dy) };
        return setBox(cur);
      }
      let { x, y, w, h } = start;
      if (mode.includes("e")) w = Math.max(MIN_W, Math.min(MAX_SIZE, start.w + dx));
      if (mode.includes("s")) h = Math.max(MIN_H, Math.min(MAX_SIZE, start.h + dy));
      // left / top edges: the opposite side stays put, so stop at the minimum / largest size and at the page edge
      if (mode.includes("w")) {
        const right = start.x + start.w;
        const nx = Math.max(0, right - MAX_SIZE, Math.min(start.x + dx, right - MIN_W));
        w = right - nx;
        x = nx;
      }
      if (mode.includes("n")) {
        const bottom = start.y + start.h;
        const ny = Math.max(0, bottom - MAX_SIZE, Math.min(start.y + dy, bottom - MIN_H));
        h = bottom - ny;
        y = ny;
      }
      cur = { ...start, x, y, w, h };
      setBox(cur);
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      setBox(null);
      if (cur !== start) onChange({ x: cur.x, y: cur.y, w: cur.w, h: cur.h });
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }

  // the colour menu (any colour) opens above the colour panel's rainbow button, always on screen
  const openMore = (kind, btn) => {
    if (more?.kind === kind) return setMore(null);
    const r = btn.getBoundingClientRect();
    const x = Math.max(8, Math.min(r.left - 140, innerWidth - MENU_W - 8));
    const y = r.top - MENU_H - 8 < 8 ? Math.max(8, Math.min(r.bottom + 8, innerHeight - MENU_H - 8)) : r.top - MENU_H - 8;
    setMore({ kind, pos: { x, y } });
  };
  const ink = editor?.getAttributes("textStyle").color || "";
  const hl = editor?.getAttributes("highlight").color || "";
  const setInk = (c) => (c ? editor.chain().focus().setColor(c).run() : editor.chain().focus().unsetColor().run());
  const setHl = (c) => (c ? editor.chain().focus().setHighlight({ color: c }).run() : editor.chain().focus().unsetHighlight().run());

  const b = box || note;
  const empty = !editor || editor.isEmpty;
  const close = () => (empty ? onDelete() : (setMenu(true), setAsking(true)));
  const fmt = (name, label, d, run) => (
    <button className={`stk-fmt${editor?.isActive(name) ? " on" : ""}`} onClick={() => run(editor.chain().focus()).run()} aria-label={label} title={label} aria-pressed={!!editor?.isActive(name)}>
      {d}
    </button>
  );

  return (
    <div
      className={`stk stk-${note.color}${box ? " moving" : ""}`}
      style={{ left: b.x, top: b.y, width: b.w, height: b.h, zIndex: z }}
      onPointerDownCapture={onFront}
      role="note"
      aria-label="Sticky note"
    >
      <div className="stk-bar" onPointerDown={(e) => drag(e, "move")}>
        <button className="stk-icon" onClick={onAdd} disabled={!canAdd} aria-label="New note" title={canAdd ? "New note" : `You have ${MAX_STICKIES} sticky notes (the most). Delete one to add another.`}>
          <Icon d="M12 5v14M5 12h14" />
        </button>
        <span className="stk-grip" aria-hidden="true">
          {note.day && <em className="stk-day" title="This note shows only on this date">📌 {pinLabel(note.day)}</em>}
        </span>
        <button className={`stk-icon${menu ? " on" : ""}`} onClick={() => (setMenu((m) => !m), setAsking(false))} aria-label="Menu" title="Menu" aria-expanded={menu}>
          <Icon d="M6 12h.01M12 12h.01M18 12h.01" />
        </button>
        <button className="stk-icon" onClick={close} aria-label="Close note" title="Close">
          <Icon d="M6 6l12 12M18 6 6 18" />
        </button>
      </div>

      {menu && (
        <div className="stk-menu">
          {asking ? (
            <div className="stk-ask">
              <b>Delete this note?</b>
              <div>
                <button className="stk-del" onClick={onDelete}>
                  Delete
                </button>
                <button onClick={() => (setAsking(false), setMenu(false))}>Keep</button>
              </div>
            </div>
          ) : (
            <>
              <div className="stk-colours" role="group" aria-label="Note colour">
                {STICKY_COLOURS.map((c) => (
                  <button
                    key={c}
                    className={`stk-swatch stk-${c}${note.color === c ? " on" : ""}`}
                    onClick={() => (onChange({ color: c }), setMenu(false))}
                    aria-label={COLOUR_NAMES[c]}
                    title={COLOUR_NAMES[c]}
                  />
                ))}
              </div>
              <div className="stk-pin">
                <span className="stk-pal-lbl">Show on</span>
                <div className="stk-pin-row">
                  <button className={`stk-pin-opt${note.day ? "" : " on"}`} onClick={() => onChange({ day: undefined })}>
                    Every day
                  </button>
                  <label className={`stk-pin-opt${note.day ? " on" : ""}`} title="Only on this date (like a mini reminder)">
                    <Icon d="M9 3h6l-1 6 3 3H7l3-3zM12 15v6" size={14} />
                    <input
                      type="date"
                      value={note.day || ""}
                      onChange={(e) => e.target.value && onChange({ day: e.target.value })}
                      aria-label="Show this note only on this date"
                    />
                  </label>
                </div>
              </div>
              <button className="stk-menu-item" onClick={() => setAsking(true)}>
                <Icon d="M5 7h14M10 11v6M14 11v6M7 7l1 12h8l1-12M9.5 7V4.5h5V7" />
                Delete note
              </button>
            </>
          )}
        </div>
      )}

      <EditorContent editor={editor} className="stk-text" />
      {msg && <p className="stk-msg">{msg}</p>}

      {editor && (
        <div className="stk-tools" role="toolbar" aria-label="Text style">
          {fmt("bold", "Bold", <b>B</b>, (c) => c.toggleBold())}
          {fmt("italic", "Italic", <i>I</i>, (c) => c.toggleItalic())}
          {fmt("underline", "Underline", <u>U</u>, (c) => c.toggleUnderline())}
          {fmt("strike", "Strikethrough", <s>ab</s>, (c) => c.toggleStrike())}
          {fmt("bulletList", "Bullet list", <Icon d="M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01" />, (c) => c.toggleBulletList())}
          <button
            className={`stk-fmt stk-colour-btn${pal ? " on" : ""}`}
            style={{ "--ink-now": ink || "var(--ink)", "--hl-now": hl || "transparent" }}
            onClick={() => (setPal((p) => !p), setMore(null))}
            aria-label="Text colour and highlight"
            title="Text colour and highlight"
            aria-expanded={pal}
          >
            <span className="stk-a">A</span>
          </button>
        </div>
      )}

      {editor && pal && (
        <div className="stk-pal" role="group" aria-label="Text colour and highlight">
          <span className="stk-pal-lbl">Text colour</span>
          <div className="stk-pal-row">
            {TEXT_COLOURS.map((c, i) => (
              <button
                key={c || "normal"}
                className={`stk-sw${c ? "" : " stk-sw-ink"}${ink === c ? " on" : ""}`}
                style={c ? { background: c } : undefined}
                onClick={() => setInk(c)}
                aria-label={`Text colour ${TEXT_NAMES[i]}`}
                title={TEXT_NAMES[i]}
              />
            ))}
            <button
              className={`stk-sw stk-sw-rainbow${ink && !TEXT_COLOURS.includes(ink) ? " on" : ""}`}
              style={ink && !TEXT_COLOURS.includes(ink) ? { "--c": ink } : undefined}
              onClick={(e) => openMore("color", e.currentTarget)}
              aria-label="Text colour: more colours"
              aria-expanded={more?.kind === "color"}
              title="More colours"
            />
          </div>
          <span className="stk-pal-lbl">Highlight</span>
          <div className="stk-pal-row">
            <button className={`stk-sw stk-sw-hl stk-sw-none${hl ? "" : " on"}`} onClick={() => setHl("")} aria-label="No highlight" title="No highlight" />
            {NOTE_HIGHLIGHTS.map((c, i) => (
              <button key={c} className={`stk-sw stk-sw-hl${hl === c ? " on" : ""}`} style={{ background: c }} onClick={() => setHl(c)} aria-label={`Highlight ${HIGHLIGHT_NAMES[i]}`} title={HIGHLIGHT_NAMES[i]} />
            ))}
            <button
              className={`stk-sw stk-sw-hl stk-sw-rainbow${hl && !NOTE_HIGHLIGHTS.includes(hl) ? " on" : ""}`}
              style={hl && !NOTE_HIGHLIGHTS.includes(hl) ? { "--c": hl } : undefined}
              onClick={(e) => openMore("highlight", e.currentTarget)}
              aria-label="Highlight: more colours"
              aria-expanded={more?.kind === "highlight"}
              title="More colours"
            />
          </div>
        </div>
      )}
      {more &&
        editor &&
        createPortal(
          <ColourMenu
            key={more.kind}
            title={more.kind === "color" ? "Text colour" : "Highlight colour"}
            start={more.kind === "color" ? ink || "#1b1b1b" : hl || "#ffd84c"}
            pos={more.pos}
            onClose={() => setMore(null)}
            onPick={(c) => {
              if (more.kind === "color") setInk(c);
              else setHl(c);
              setMore(null);
            }}
          />,
          document.body
        )}

      <div className="stk-resize" onPointerDown={(e) => drag(e, "se")} aria-hidden="true" />
      {["n", "s", "e", "w", "ne", "nw", "sw"].map((d) => (
        <div key={d} className={`stk-edge stk-edge-${d}`} onPointerDown={(e) => drag(e, d)} aria-hidden="true" />
      ))}
    </div>
  );
}

/* All the notes, placed on the page. `notes` comes from the saved data; `onNotes` saves a new list. */
export function StickyNotes({ notes, onNotes, freshId }) {
  const [order, setOrder] = useState([]); // ids, last = in front (this browser only, never saved)
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const front = (id) => setOrder((o) => (o.at(-1) === id ? o : [...o.filter((x) => x !== id), id]));
  const update = (id, patch) => onNotes(notesRef.current.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  const remove = (id) => onNotes(notesRef.current.filter((n) => n.id !== id));
  const add = (from) => {
    if (notesRef.current.length >= MAX_STICKIES) return;
    const n = newSticky(from);
    onNotes([...notesRef.current, n], n.id);
    front(n.id);
  };
  return createPortal(
    <div className="stk-layer">
      {notes.map((n, i) => (
        <StickyNote
          key={n.id}
          note={n}
          z={order.includes(n.id) ? 40 + order.indexOf(n.id) : 1 + i} // inside the layer: clicked notes come to the front
          fresh={n.id === freshId}
          canAdd={notes.length < MAX_STICKIES}
          onFront={() => front(n.id)}
          onChange={(patch) => update(n.id, patch)}
          onAdd={() => add(n)}
          onDelete={() => remove(n.id)}
        />
      ))}
    </div>,
    document.body
  );
}
