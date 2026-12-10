"use client";

import { useEffect, useRef, useState } from "react";
import type { Idea } from "@/lib/board";
import { ideasOf, type VersionRow } from "./data";
import { MiniMosaic, VersionThumb } from "./mini-mosaic";

type Props = {
  name: string;
  head: VersionRow | undefined;
  strip: VersionRow[];
  fresh: boolean;
};

/** One board on the wall: head mosaic (crossfades on change), badge, areas, affirmation, evolution strip. */
export function WallCard({ name, head, strip, fresh }: Props) {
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

  const first = ideas[0];
  const areas = Array.from(new Set(ideas.map((i) => i.area))).slice(0, 4);

  return (
    <article
      className={`flex min-h-0 flex-col rounded-[14px] bg-[#2A211A] p-2 transition-[outline-color] duration-500 ${
        fresh ? "outline outline-[3px] outline-[var(--mostaza)]" : "outline outline-[3px] outline-transparent"
      }`}
    >
      <div className="relative min-h-0 w-full flex-1">
        {prev && (
          <div className="absolute inset-0">
            <MiniMosaic ideas={prev.ideas} />
          </div>
        )}
        <div key={head?.id ?? "none"} className={`absolute inset-0 ${prev ? "wall-fade-in" : ""}`}>
          <MiniMosaic ideas={ideas} />
        </div>
        {head?.status === "pending" && <div className="vb-shimmer pointer-events-none absolute inset-0 rounded-[10px]" />}
        {head && (
          <span className="absolute left-1.5 top-1.5 max-w-[85%] truncate rounded-full bg-[rgba(22,17,13,.82)] px-2 py-0.5 text-[11px] font-medium leading-[14px] text-[var(--on-wall)]">
            v{head.n} · {head.label}
          </span>
        )}
      </div>
      <p className="mx-1 mt-2 line-clamp-2 font-display text-[15px] font-medium leading-[19px]">
        {first?.affirmation ?? first?.title ?? "Imaginando su 2027…"}
      </p>
      <div className="mx-1 mt-1 flex items-center justify-between gap-2">
        <p className="truncate text-xs leading-4 text-[#C2AE9C]">
          {name}
          {areas.length > 0 && <span className="text-[#8F7C6C]"> · {areas.join(" · ")}</span>}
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
