import type { Idea } from "@/lib/board";
import { ideaSrc } from "./data";

const FALLBACK = ["#E2765C", "#F1ECE7", "#D9C2AA", "#C9A27E", "#EFEAE5"];

/** Collage thumbnail: first idea 2×2, the rest fill a dense grid. `radius` overrides the corner rounding. */
export function MiniMosaic({
  ideas,
  className = "",
  radius = 10,
}: {
  ideas: Idea[];
  className?: string;
  radius?: number;
}) {
  // ≤3 ideas: 3×2 grid (hero + 2). 4+: 4×2 grid (hero + up to 4).
  const cols = ideas.length <= 3 ? 3 : 4;
  const shown = ideas.slice(0, cols === 3 ? 3 : 5);
  if (shown.length === 0) {
    return <div className={`h-full w-full bg-[#F1ECE7] ${className}`} style={{ borderRadius: radius }} />;
  }
  return (
    <div
      className={`grid h-full w-full grid-rows-2 gap-[3px] overflow-hidden ${className}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoFlow: "dense", borderRadius: radius }}
    >
      {shown.map((idea, i) => {
        const wide = cols === 4 && shown.length === 4 && i === 3; // fill the last row when 4 ideas
        const src = ideaSrc(idea);
        return (
          <div
            key={idea.idea_id ?? i}
            className={`relative overflow-hidden ${i === 0 ? "col-span-2 row-span-2" : wide ? "col-span-2" : ""}`}
            style={{ background: FALLBACK[i % FALLBACK.length] }}
          >
            {src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={idea.title ?? idea.area} className="h-full w-full object-cover" loading="lazy" />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Tiny square thumbnail of a version (its first idea). The current one gets a coral outline. */
export function VersionThumb({ ideas, current }: { ideas: Idea[]; current: boolean }) {
  const src = ideaSrc(ideas[0]);
  return (
    <span
      className={`block h-7 w-7 overflow-hidden rounded-[3px] bg-[#F1ECE7] ${
        current ? "opacity-100 outline outline-2 outline-offset-1 outline-[#E2765C]" : "opacity-75"
      }`}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
      )}
    </span>
  );
}
