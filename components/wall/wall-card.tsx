"use client";

import { useEffect, useRef, useState } from "react";
import type { Idea } from "@/lib/board";
import { ideasOf, type VersionRow } from "./data";
import { MiniMosaic, VersionThumb } from "./mini-mosaic";

type Props = {
  id: string;
  name: string;
  head: VersionRow | undefined;
  strip: VersionRow[];
  fresh: boolean;
  /** Card width in px; every inner size derives from it. */
  width: number;
};

/** Polaroid proportions for a given card width: square photo, slim frame, deeper bottom lip for the caption. */
export function polaroidMetrics(width: number) {
  const pad = Math.max(7, Math.round(width * 0.045));
  const photo = width - pad * 2;
  const hand = Math.max(17, Math.min(32, Math.round(width * 0.09)));
  const meta = width < 190 ? 11 : 13;
  const thumb = width < 190 ? 16 : 20;
  const gap = Math.round(pad * 0.7);
  const caption = Math.round(hand * 1.05) + 3 + Math.max(thumb + 2, meta + 6);
  const height = pad + photo + gap + caption + pad;
  return { pad, photo, hand, meta, thumb, gap, height };
}

/** Deterministic tilt in [-2°, 2°] from the board id, so a polaroid keeps its angle across renders. */
function tiltOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const deg = ((Math.abs(h) % 81) - 40) / 20; // -2.00 … 2.00
  return Math.abs(deg) < 0.6 ? (deg < 0 ? -0.8 : 0.8) : deg;
}

/** One board pinned on the cork: polaroid with the head mosaic (crossfades on change), Caveat caption, evolution strip. */
export function WallCard({ id, name, head, strip, fresh, width }: Props) {
  const ideas = ideasOf(head);
  const [prev, setPrev] = useState<{ key: string; ideas: Idea[] } | null>(null);
  const last = useRef<{ id: string | undefined; ideas: Idea[] }>({ id: head?.id, ideas });

  // Keep the previous head's mosaic underneath so the new one can fade in over it.
  useEffect(() => {
    if (head?.id && last.current.id && head.id !== last.current.id) {
      setPrev({ key: last.current.id, ideas: last.current.ideas });
      const t = setTimeout(() => setPrev(null), 1400);
      last.current = { id: head.id, ideas };
      return () => clearTimeout(t);
    }
    last.current = { id: head?.id, ideas };
  }, [head?.id, ideas]);

  const m = polaroidMetrics(width);
  const areas = Array.from(new Set(ideas.map((i) => i.area))).slice(0, 4);
  const tilt = tiltOf(id);
  const pin = Math.max(14, Math.min(22, Math.round(width * 0.075)));

  return (
    <article
      className="relative flex flex-col rounded-[3px] bg-[#FFFFFF] transition-[box-shadow,transform] duration-500"
      style={{
        width,
        height: m.height,
        padding: m.pad,
        transform: `rotate(${tilt}deg)${fresh ? " scale(1.04)" : ""}`,
        boxShadow: fresh
          ? "0 0 0 4px #E2765C, 0 14px 28px rgba(0,0,0,.32)"
          : "0 10px 22px rgba(0,0,0,.28), 0 2px 4px rgba(0,0,0,.12)",
        zIndex: fresh ? 2 : undefined,
      }}
    >
      {/* coral pushpin */}
      <span
        aria-hidden
        className="absolute left-1/2 z-10 -translate-x-1/2 rounded-full"
        style={{
          width: pin,
          height: pin,
          top: -pin / 2,
          background: "radial-gradient(circle at 35% 32%, #F6B4A3 0 18%, #E2765C 42%, #B9543C 100%)",
          boxShadow: "0 3px 4px rgba(0,0,0,.4)",
        }}
      />
      <div className="relative shrink-0" style={{ width: m.photo, height: m.photo }}>
        {prev && (
          <div className="absolute inset-0">
            <MiniMosaic ideas={prev.ideas} px={m.photo} />
          </div>
        )}
        <div key={head?.id ?? "none"} className={`absolute inset-0 ${prev ? "wall-fade-in" : ""}`}>
          <MiniMosaic ideas={ideas} px={m.photo} />
        </div>
        {head?.status === "pending" && <div className="vb-shimmer pointer-events-none absolute inset-0" />}
      </div>
      <p
        className="truncate px-0.5 font-hand text-[#2A1E16]"
        style={{ marginTop: m.gap, fontSize: m.hand, lineHeight: `${Math.round(m.hand * 1.05)}px` }}
      >
        {areas.length > 0 ? areas.join(" · ") : "Imaginando su 2027…"}
      </p>
      <div className="mt-[3px] flex min-w-0 flex-1 items-center justify-between gap-2 px-0.5">
        <p className="min-w-0 truncate text-[#6B5747]" style={{ fontSize: m.meta, lineHeight: `${m.meta + 4}px` }}>
          <span className="font-semibold text-[#2A1E16]">{name}</span>
          {head && <> · v{head.n}</>}
        </p>
        <div className="flex shrink-0 gap-[5px]">
          {strip.length > 1 && strip.slice(-(width < 190 ? 3 : 4)).map((v) => (
            <VersionThumb key={v.id} ideas={ideasOf(v)} current={v.id === head?.id} size={m.thumb} />
          ))}
        </div>
      </div>
    </article>
  );
}
