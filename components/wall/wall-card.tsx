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
};

/** Deterministic tilt in [-2°, 2°] from the board id, so a polaroid keeps its angle across renders. */
function tiltOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const deg = ((Math.abs(h) % 81) - 40) / 20; // -2.00 … 2.00
  return Math.abs(deg) < 0.6 ? (deg < 0 ? -0.8 : 0.8) : deg;
}

/** One board pinned on the cork: polaroid with the head mosaic (crossfades on change), Caveat caption, evolution strip. */
export function WallCard({ id, name, head, strip, fresh }: Props) {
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

  const areas = Array.from(new Set(ideas.map((i) => i.area))).slice(0, 4);
  const tilt = tiltOf(id);

  return (
    <article
      className="relative flex min-h-0 flex-col rounded-[3px] bg-[#FFFFFF] px-[10px] pb-3 pt-[10px] transition-[box-shadow,transform] duration-500"
      style={{
        transform: `rotate(${tilt}deg)${fresh ? " scale(1.03)" : ""}`,
        boxShadow: fresh
          ? "0 0 0 4px #E2765C, 0 14px 28px rgba(0,0,0,.32)"
          : "0 10px 22px rgba(0,0,0,.28), 0 2px 4px rgba(0,0,0,.12)",
      }}
    >
      {/* coral pushpin */}
      <span
        aria-hidden
        className="absolute left-1/2 top-[-11px] z-10 h-[22px] w-[22px] -translate-x-1/2 rounded-full"
        style={{
          background: "radial-gradient(circle at 35% 32%, #F6B4A3 0 18%, #E2765C 42%, #B9543C 100%)",
          boxShadow: "0 3px 4px rgba(0,0,0,.4)",
        }}
      />
      <div className="relative min-h-0 w-full flex-1">
        {prev && (
          <div className="absolute inset-0">
            <MiniMosaic ideas={prev.ideas} radius={2} />
          </div>
        )}
        <div key={head?.id ?? "none"} className={`absolute inset-0 ${prev ? "wall-fade-in" : ""}`}>
          <MiniMosaic ideas={ideas} radius={2} />
        </div>
        {head?.status === "pending" && <div className="vb-shimmer pointer-events-none absolute inset-0" />}
      </div>
      <p className="mx-1 mt-2 line-clamp-2 font-hand text-[26px] leading-[26px] text-[#2A1E16]">
        {areas.length > 0 ? areas.join(" · ") : "Imaginando su 2027…"}
      </p>
      <div className="mx-1 mt-1 flex items-center justify-between gap-2">
        <p className="truncate text-[13px] leading-4 text-[#6B5747]">
          {name}
          {head && (
            <>
              {" "}
              · v{head.n} · {head.label}
            </>
          )}
        </p>
        <div className="flex shrink-0 gap-1">
          {strip.map((v) => (
            <VersionThumb key={v.id} ideas={ideasOf(v)} current={v.id === head?.id} />
          ))}
        </div>
      </div>
    </article>
  );
}
