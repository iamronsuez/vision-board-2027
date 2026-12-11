import type { Idea } from "@/lib/board";
import { sized } from "@/lib/img";
import { ideaSrc } from "./data";

const FALLBACK = ["#E2765C", "#F1ECE7", "#D9C2AA", "#C9A27E", "#EFEAE5"];

// Cell placement inside a square 2×2 grid, by idea count (max 4 shown).
const PLACEMENT: Record<number, string[]> = {
  1: ["col-span-2 row-span-2"],
  2: ["row-span-2", "row-span-2"],
  3: ["row-span-2", "", ""],
  4: ["", "", "", ""],
};

/**
 * Square collage of a version's ideas: 1 fills it, 2 split it, 3 = tall hero + two,
 * 4+ = 2×2. `px` is the rendered side, used to request right-sized images.
 */
export function MiniMosaic({ ideas, px, radius = 2 }: { ideas: Idea[]; px: number; radius?: number }) {
  const shown = ideas.slice(0, 4);
  if (shown.length === 0) {
    return <div className="h-full w-full bg-[#F1ECE7]" style={{ borderRadius: radius }} />;
  }
  const cells = PLACEMENT[shown.length];
  // Ask for ~2× the cell width so it stays crisp on HiDPI projectors, in coarse steps for caching.
  const want = (full: boolean) => Math.min(1024, Math.ceil(((full ? px : px / 2) * 2) / 160) * 160);
  return (
    <div
      className="grid h-full w-full grid-cols-2 grid-rows-2 gap-[3px] overflow-hidden"
      style={{ borderRadius: radius }}
    >
      {shown.map((idea, i) => {
        const src = ideaSrc(idea);
        return (
          <div
            key={idea.idea_id ?? i}
            className={`relative min-h-0 overflow-hidden ${cells[i]}`}
            style={{ background: FALLBACK[i % FALLBACK.length] }}
          >
            {src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={sized(src, want(shown.length === 1))}
                alt={idea.title ?? idea.area}
                className="absolute inset-0 h-full w-full object-cover"
                decoding="async"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Tiny square thumbnail of a version (its first idea). The current one gets a coral outline. */
export function VersionThumb({ ideas, current, size }: { ideas: Idea[]; current: boolean; size: number }) {
  const src = ideaSrc(ideas[0]);
  return (
    <span
      className={`block shrink-0 overflow-hidden rounded-[2px] bg-[#F1ECE7] ${
        current ? "opacity-100 outline outline-2 outline-offset-1 outline-[#E2765C]" : "opacity-70"
      }`}
      style={{ width: size, height: size }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={sized(src, 96)} alt="" className="h-full w-full object-cover" decoding="async" />
      )}
    </span>
  );
}
