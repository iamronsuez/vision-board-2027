"use client";

import { useEffect, useMemo, useRef } from "react";
import type { BoardVersion } from "@/lib/functions";
import { ideasOf } from "./use-board";
import { MiniMosaic } from "./MiniMosaic";

const COL = 92;
const LANE = 86;
const PAD = 26;
const THUMB = 44;

/** Assigns each version a column (by n) and a lane (branches drop to new lanes). */
function layoutTree(versions: BoardVersion[]) {
  const sorted = [...versions].sort((a, b) => a.n - b.n);
  const children = new Map<string | null, BoardVersion[]>();
  for (const v of sorted) {
    const k = v.parent_id ?? null;
    children.set(k, [...(children.get(k) ?? []), v]);
  }
  const lane = new Map<string, number>();
  let maxLane = 0;
  const visit = (v: BoardVersion, l: number) => {
    lane.set(v.id, l);
    (children.get(v.id) ?? []).forEach((c, i) => {
      if (i === 0) visit(c, l);
      else visit(c, ++maxLane);
    });
  };
  (children.get(null) ?? []).forEach((root, i) => visit(root, i === 0 ? 0 : ++maxLane));
  // Orphans (parent not loaded yet) go on lane 0.
  for (const v of sorted) if (!lane.has(v.id)) lane.set(v.id, 0);
  const col = new Map(sorted.map((v, i) => [v.id, i]));
  return { sorted, lane, col, lanes: maxLane + 1 };
}

export function VersionTimeline({
  versions,
  headId,
  selectedId,
  onSelect,
}: {
  versions: BoardVersion[];
  headId: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { sorted, lane, col, lanes } = useMemo(() => layoutTree(versions), [versions]);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ left: scroller.current.scrollWidth, behavior: "smooth" });
  }, [sorted.length]);

  const pos = (id: string) => ({
    x: PAD + (col.get(id) ?? 0) * COL + THUMB / 2,
    y: 12 + (lane.get(id) ?? 0) * LANE + THUMB / 2,
  });
  const width = PAD * 2 + Math.max(sorted.length - 1, 0) * COL + THUMB;
  const height = 12 + lanes * LANE;

  return (
    <div ref={scroller} className="overflow-x-auto pb-2">
      <div className="relative" style={{ width, height }}>
        <svg className="absolute inset-0" width={width} height={height} aria-hidden>
          {sorted.map((v) => {
            if (!v.parent_id || !col.has(v.parent_id)) return null;
            const a = pos(v.parent_id);
            const b = pos(v.id);
            const d =
              a.y === b.y
                ? `M${a.x} ${a.y}H${b.x}`
                : `M${a.x} ${a.y} Q${a.x} ${b.y} ${a.x + 30} ${b.y} H${b.x}`;
            return <path key={v.id} d={d} className="fill-none stroke-line" strokeWidth={3} />;
          })}
        </svg>
        {sorted.map((v) => {
          const p = pos(v.id);
          const isHead = v.id === headId;
          const isSel = v.id === selectedId;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(v.id)}
              className="absolute flex w-[84px] flex-col items-center text-center"
              style={{ left: p.x - 42, top: p.y - THUMB / 2 }}
              title={`v${v.n} · ${v.label}`}
            >
              <span
                className={`rounded-[10px] ${
                  isHead ? "ring-[3px] ring-accent" : isSel ? "ring-2 ring-ink" : "ring-2 ring-transparent"
                } ${v.status === "pending" ? "animate-pulse" : ""}`}
              >
                <MiniMosaic ideas={ideasOf(v)} size={THUMB} />
              </span>
              <span className="mt-1 text-xs font-semibold leading-4">
                v{v.n}
                {isHead && <span className="ml-1 font-medium text-accent">· actual</span>}
              </span>
              <span className="line-clamp-2 text-[10px] leading-3 text-ink-muted">{v.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
