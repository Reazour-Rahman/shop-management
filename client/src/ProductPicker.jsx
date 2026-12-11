// Product picker with a card for every product (Product Sale, Service Sale product listing, Purchase).
// It replaces the plain <select>. It only shows the product data and calls onChange(productId) exactly like
// the old select did, so the selection, stock and amount logic of the pages is unchanged.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./ProductPicker.css";

const has = (v) => v !== undefined && v !== null && String(v).trim() !== "";
const fmt = (n) => {
  const x = Math.round((Number(n) || 0) * 100) / 100;
  return x.toLocaleString("en-US", { maximumFractionDigits: 2 });
};
const stockState = (p) => {
  if (p.isService) return "service";
  const s = Number(p.stock) || 0;
  if (s <= 0) return "out";
  if (has(p.lowStock) && s <= Number(p.lowStock)) return "low";
  return "ok";
};

const FIELDS = [
  ["Size", "size"],
  ["Thickness", "thickness"],
  ["Grade", "grade"],
  ["Color", "color"],
  ["LTH", "lth"],
  ["WTH", "wth"],
];

function Stats({ p }) {
  const st = stockState(p);
  if (st === "service")
    return <div className="pp-service">Service · no stock</div>;
  return (
    <div className="pp-stats">
      <div className={`pp-stat pp-stock pp-${st}`}>
        <span className="pp-stat-label">
          {st === "out" ? "Out of stock" : st === "low" ? "Stock · low" : "Stock"}
        </span>
        <span className="pp-stat-val">
          {fmt(p.stock)} <small>{p.unit}</small>
        </span>
      </div>
      <div className="pp-stat pp-pcs">
        <span className="pp-stat-label">Pieces</span>
        <span className="pp-stat-val">
          {fmt(p.pcs || 0)} <small>pcs</small>
        </span>
      </div>
    </div>
  );
}

// One product as a card (used inside the list)
export function ProductCard({ p, number, selected, active, onPick, onHover }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={!!selected}
      className={"pp-card" + (selected ? " is-selected" : "") + (active ? " is-active" : "")}
      onClick={onPick}
      onMouseMove={onHover}
    >
      <div className="pp-card-head">
        {number ? <span className="pp-no">{number}</span> : null}
        <span className="pp-name">{p.name}</span>
        {has(p.brand) && <span className="pp-brand">{p.brand}</span>}
      </div>
      {(!p.isService || FIELDS.some(([, key]) => has(p[key]))) && (
      <div className="pp-attrs">
        {FIELDS.map(([label, key]) => (
          <div key={key} className="pp-attr">
            <span className="pp-attr-label">{label}</span>
            <span className={"pp-attr-val" + (has(p[key]) ? "" : " is-empty")}>
              {has(p[key]) ? p[key] : "–"}
            </span>
          </div>
        ))}
      </div>
      )}
      <Stats p={p} />
    </button>
  );
}

export default function ProductPicker({
  products,
  value,
  onChange,
  required = false,
  placeholder = "Choose product…",
  showIndex = false,
  minWidth = 240,
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [act, setAct] = useState(0);
  const [pos, setPos] = useState(null);
  const trig = useRef(null);
  const panel = useRef(null);
  const search = useRef(null);

  const selected = products.find((p) => p._id === value);
  const rows = useMemo(
    () => products.map((p, i) => ({ p, no: showIndex ? i + 1 : null })),
    [products, showIndex],
  );
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter(({ p, no }) => {
      if (no && String(no) === t.replace("#", "")) return true;
      return [p.name, p.label, p.brand, p.size, p.thickness, p.grade, p.color, p.lth, p.wth]
        .filter(has)
        .join(" ")
        .toLowerCase()
        .includes(t);
    });
  }, [rows, q]);

  const place = () => {
    const el = trig.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const width = Math.min(Math.max(r.width, 640), vw - 16);
    const left = Math.max(8, Math.min(r.left, vw - width - 8));
    const below = vh - r.bottom - 12, above = r.top - 12;
    const down = below >= 340 || below >= above;
    const room = Math.max(220, Math.min(560, down ? below : above));
    setPos(
      down
        ? { left, width, top: r.bottom + 4, maxHeight: room }
        : { left, width, bottom: vh - r.top + 4, maxHeight: room },
    );
  };

  useEffect(() => {
    if (!open) return;
    place();
    const t = setTimeout(() => search.current && search.current.focus(), 0);
    const onDoc = (e) => {
      if (panel.current?.contains(e.target) || trig.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onMove = () => place();
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  useEffect(() => {
    setAct(0);
  }, [q, open]);
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector(".pp-card.is-active")?.scrollIntoView({ block: "nearest" });
  }, [act, open]);

  const choose = (id) => {
    onChange(id);
    setOpen(false);
    setQ("");
    trig.current?.focus();
  };
  const keys = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      trig.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setAct((a) => Math.min(a + 1, list.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAct((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submit the sale form from here
      if (list[act]) choose(list[act].p._id);
    }
  };

  const target = open ? trig.current?.closest(".modal") || document.body : null;
  const st = selected ? stockState(selected) : "";

  return (
    <div className="pp" style={{ minWidth }}>
      <button
        type="button"
        ref={trig}
        className={"pp-trigger" + (open ? " is-open" : "") + (selected ? " has-value" : "")}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!open) place(); // position first, so the panel never flashes in the wrong spot
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
            e.preventDefault();
            place();
            setOpen(true);
          }
        }}
      >
        {selected ? (
          <>
            <span className="pp-sel-main">
              <span className="pp-sel-name">{selected.name}</span>
              <span className="pp-sel-meta">
                {[selected.brand, selected.size, selected.thickness && `${selected.thickness} mm`, selected.grade, selected.color]
                  .filter(has)
                  .join(" · ") || "–"}
              </span>
            </span>
            {st !== "service" && (
              <span className="pp-sel-stats">
                <span className={`pp-chip pp-chip-stock pp-${st}`}>
                  {fmt(selected.stock)} {selected.unit}
                </span>
                <span className="pp-chip pp-chip-pcs">{fmt(selected.pcs || 0)} pcs</span>
              </span>
            )}
          </>
        ) : (
          <span className="pp-ph">{placeholder}</span>
        )}
        <span className="pp-caret" aria-hidden="true">▾</span>
      </button>
      {/* keeps the browser's "required" check working like the old select did */}
      <input
        className="pp-req"
        tabIndex={-1}
        required={required}
        value={value || ""}
        onChange={() => {}}
        aria-hidden="true"
      />
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            className="pp-panel"
            style={pos}
            role="listbox"
            onKeyDown={keys}
          >
            <div className="pp-bar">
              <input
                ref={search}
                className="pp-search"
                placeholder="Search name, brand, size, thickness, grade, color…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={keys}
              />
              <span className="pp-count">
                {list.length} of {products.length}
              </span>
              {value ? (
                <button type="button" className="pp-clear" onClick={() => choose("")}>
                  Clear
                </button>
              ) : null}
            </div>
            <div className="pp-grid">
              {list.map(({ p, no }, k) => (
                <ProductCard
                  key={p._id}
                  p={p}
                  number={no}
                  selected={p._id === value}
                  active={k === act}
                  onPick={() => choose(p._id)}
                  onHover={() => act !== k && setAct(k)}
                />
              ))}
              {!list.length && <div className="pp-none">No product matches “{q}”.</div>}
            </div>
          </div>,
          target,
        )}
    </div>
  );
}
