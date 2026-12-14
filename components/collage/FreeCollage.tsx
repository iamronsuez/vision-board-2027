"use client";
// Free collage ("Mi diseño"): every idea and own photo as a tile you can drag, resize (corner
// handle) and rotate (top handle). Read-only on the wall; the print draws the same geometry
// (lib/print/wall-designs.ts → libre).
import { useEffect, useMemo, useRef, useState } from "react";
import type { Design, DesignItem, Idea } from "@/lib/board";
import { DESIGN_BGS, resolveDesign, tileBox } from "@/lib/collage-design";
import { VImage, ratioProbeSrc } from "@/components/ui/v-image";
import { ideaSrc } from "@/components/wall/data";
import { hashUnit } from "@/components/wall/collage/justify";

const FALLBACK = ["#E2765C", "#F1ECE7", "#D9C2AA", "#C9A27E", "#EFEAE5"];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Native width/height of each tile's image (4:3 until it loads). */
export function useRatios(tiles: Idea[]): number[] {
  const [bySrc, setBySrc] = useState<Record<string, number>>({});
  const asked = useRef(new Set<string>());
  const srcs = tiles.map(ideaSrc);
  const key = srcs.join("|");
  useEffect(() => {
    for (const src of key.split("|")) {
      if (!src || asked.current.has(src)) continue;
      asked.current.add(src);
      const im = new Image();
      im.onload = () =>
        im.naturalWidth && im.naturalHeight && setBySrc((m) => ({ ...m, [src]: im.naturalWidth / im.naturalHeight }));
      im.src = ratioProbeSrc(src);
    }
  }, [key]);
  return srcs.map((s) => (s && bySrc[s]) || 4 / 3);
}

export function CorkBackground({ bg }: { bg: Design["bg"] }) {
  if (bg !== "corcho") return null;
  return (
    <div
      aria-hidden
      className="absolute inset-0"
      style={{
        background:
          "radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.6px) 0 0 / 7px 7px, radial-gradient(ellipse at 50% 40%, #D8B995 0%, #C9A27E 70%, #BD946C 100%)",
      }}
    />
  );
}

type Drag = {
  id: string;
  mode: "move" | "resize" | "rotate";
  px: number;
  py: number;
  it0: DesignItem;
  rect: DOMRect;
  cx: number;
  cy: number;
  d0: number;
  moved: boolean;
  raised: boolean;
};

export function FreeCollage({
  tiles,
  ratios,
  design,
  width,
  editable = false,
  pending = false,
  onCommit,
  selected,
  onSelect,
}: {
  tiles: Idea[];
  ratios: number[];
  design: Design | null | undefined;
  width: number;
  editable?: boolean;
  pending?: boolean;
  onCommit?: (d: Design) => void;
  /** Controlled selection (the editor's layers panel); uncontrolled when omitted. */
  selected?: string | null;
  onSelect?: (id: string | null) => void;
}) {
  const idsKey = tiles.map((t) => t.idea_id).join("|");
  const ratiosKey = ratios.map((r) => r.toFixed(3)).join("|");
  const designKey = JSON.stringify(design ?? null);
  const resolved = useMemo(
    () => resolveDesign(idsKey ? idsKey.split("|") : [], ratios, design),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idsKey, ratiosKey, designKey],
  );

  // Local copy while dragging (and until the saved design comes back).
  const [local, setLocal] = useState<Design | null>(null);
  const draft = useRef<Design | null>(null);
  const drag = useRef<Drag | null>(null);
  useEffect(() => {
    if (!drag.current) {
      setLocal(null);
      draft.current = null;
    }
  }, [designKey, idsKey]);
  const d = local ?? resolved;
  const H = width / d.aspect;
  const [ownSel, setOwnSel] = useState<string | null>(null);
  const sel = onSelect ? (selected ?? null) : ownSel;
  const setSel = (id: string | null) => (onSelect ? onSelect(id) : setOwnSel(id));
  const canvas = useRef<HTMLDivElement>(null);
  const byId = new Map(tiles.map((t, i) => [t.idea_id, i]));

  const apply = (nd: Design) => {
    draft.current = nd;
    setLocal(nd);
  };

  function start(e: React.PointerEvent, id: string, mode: Drag["mode"]) {
    if (!editable || !canvas.current) return;
    e.preventDefault();
    e.stopPropagation();
    const base = draft.current ?? d;
    const maxZ = Math.max(...base.items.map((i) => i.z));
    const cur = base.items.find((i) => i.id === id);
    if (!cur) return;
    const raised = cur.z !== maxZ || base.items.filter((i) => i.z === maxZ).length > 1;
    const it0 = raised ? { ...cur, z: maxZ + 1 } : cur;
    const rect = canvas.current.getBoundingClientRect();
    const cx = rect.left + it0.x * rect.width;
    const cy = rect.top + it0.y * rect.height;
    drag.current = { id, mode, px: e.clientX, py: e.clientY, it0, rect, cx, cy, d0: Math.hypot(e.clientX - cx, e.clientY - cy), moved: false, raised };
    setSel(id);
    apply({ ...base, items: base.items.map((i) => (i.id === id ? it0 : i)) });

    const move = (ev: PointerEvent) => {
      const g = drag.current;
      if (!g || !draft.current) return;
      const dx = ev.clientX - g.px;
      const dy = ev.clientY - g.py;
      if (!g.moved && Math.hypot(dx, dy) < 3) return;
      g.moved = true;
      let next: DesignItem;
      if (g.mode === "move")
        next = { ...g.it0, x: clamp(g.it0.x + dx / g.rect.width, -0.15, 1.15), y: clamp(g.it0.y + dy / g.rect.height, -0.15, 1.15) };
      else if (g.mode === "resize")
        next = { ...g.it0, w: clamp((g.it0.w * Math.hypot(ev.clientX - g.cx, ev.clientY - g.cy)) / Math.max(8, g.d0), 0.06, 1) };
      else {
        let a = (Math.atan2(ev.clientY - g.cy, ev.clientX - g.cx) * 180) / Math.PI + 90;
        if (a > 180) a -= 360;
        if (Math.abs(a) < 3) a = 0;
        next = { ...g.it0, r: Math.round(a * 10) / 10 };
      }
      apply({ ...draft.current, items: draft.current.items.map((i) => (i.id === g.id ? next : i)) });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const g = drag.current;
      drag.current = null;
      if (g && (g.moved || g.raised) && draft.current) onCommit?.(draft.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const ink = d.bg === "pizarra" ? "#F7F1EA" : "#2A1E16";
  const order = [...d.items].sort((a, b) => a.z - b.z);

  return (
    <div
      ref={canvas}
      className="relative overflow-hidden rounded-[6px] shadow-[inset_0_0_0_1px_rgba(0,0,0,.06)]"
      style={{ width, height: H, background: DESIGN_BGS[d.bg].color }}
      onPointerDown={() => setSel(null)}
    >
      <CorkBackground bg={d.bg} />
      {order.map((it) => {
        const k = byId.get(it.id);
        if (k === undefined) return null;
        const idea = tiles[k];
        const tw = it.w * width;
        const b = tileBox(tw, ratios[k] ?? 4 / 3, d);
        const polaroid = d.frame === "polaroid";
        const caption = idea.affirmation || idea.title;
        const selected = editable && sel === it.id;
        return (
          <div
            key={it.id}
            className={`absolute select-none ${editable ? "cursor-grab active:cursor-grabbing" : ""}`}
            style={{
              left: it.x * width - tw / 2,
              top: it.y * H - b.h / 2,
              width: tw,
              height: b.h,
              transform: `rotate(${it.r}deg)`,
              zIndex: it.z,
              touchAction: editable ? "none" : undefined,
            }}
            onPointerDown={(e) => start(e, it.id, "move")}
          >
            <div
              className="absolute inset-0"
              style={{
                background: polaroid ? "#FFFFFF" : "transparent",
                padding: b.pad,
                boxShadow: polaroid ? "0 8px 18px rgba(40,25,10,.28), 0 1px 3px rgba(0,0,0,.12)" : undefined,
              }}
            >
              <div
                className="relative overflow-hidden"
                style={{
                  width: b.imgW,
                  height: b.imgH,
                  background: FALLBACK[k % FALLBACK.length],
                  boxShadow: polaroid ? undefined : "0 8px 18px rgba(40,25,10,.3)",
                }}
              >
                <VImage src={ideaSrc(idea)} alt={idea.title || caption || "Foto"} sizes={`${Math.ceil(tw)}px`} draggable={false} eager />
                {pending && !idea.locked && !idea.snap && <div className="vb-shimmer absolute inset-0" />}
              </div>
              {polaroid && d.captions && caption && (
                <p
                  className="line-clamp-2 text-center font-hand leading-[1.02] text-[#2A1E16]"
                  style={{ fontSize: Math.max(9, tw * 0.072), paddingTop: b.lip * 0.1, paddingLeft: b.pad * 0.5, paddingRight: b.pad * 0.5 }}
                >
                  {caption}
                </p>
              )}
            </div>
            {polaroid && (
              <span
                aria-hidden
                className="absolute left-1/2 top-0"
                style={{
                  width: tw * 0.34,
                  height: tw * 0.09,
                  transform: `translate(-50%, -45%) rotate(${hashUnit(it.id, 3) * 8}deg)`,
                  background: k % 2 ? "rgba(226,118,92,.55)" : "rgba(246,226,170,.78)",
                  boxShadow: "0 1px 2px rgba(0,0,0,.12)",
                }}
              />
            )}
            {!polaroid && d.captions && caption && (
              <span
                className="absolute bottom-[6%] left-1/2 max-w-[92%] -translate-x-1/2 truncate rounded-full bg-[rgba(255,255,255,.9)] px-2 font-hand text-[#2A1E16]"
                style={{ fontSize: Math.max(9, tw * 0.065) }}
              >
                {caption}
              </span>
            )}
            {selected && (
              <>
                <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-[3px] outline outline-2 outline-[#E2765C]" />
                <button
                  type="button"
                  aria-label="Girar"
                  title="Arrastra para girar"
                  onPointerDown={(e) => start(e, it.id, "rotate")}
                  className="absolute left-1/2 top-[-34px] grid h-7 w-7 -translate-x-1/2 cursor-alias place-items-center rounded-full bg-[#E2765C] text-[14px] text-white shadow"
                  style={{ touchAction: "none" }}
                >
                  ⟳
                </button>
                <button
                  type="button"
                  aria-label="Cambiar tamaño"
                  title="Arrastra para agrandar o achicar"
                  onPointerDown={(e) => start(e, it.id, "resize")}
                  className="absolute bottom-[-12px] right-[-12px] grid h-7 w-7 cursor-nwse-resize place-items-center rounded-full border-2 border-white bg-[#E2765C] text-[12px] text-white shadow"
                  style={{ touchAction: "none" }}
                >
                  ⤡
                </button>
              </>
            )}
          </div>
        );
      })}
      {!tiles.length && (
        <p className="absolute inset-0 grid place-items-center font-hand text-[28px]" style={{ color: ink }}>
          Imaginando…
        </p>
      )}
    </div>
  );
}
