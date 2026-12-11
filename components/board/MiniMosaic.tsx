import type { Idea } from "@/lib/board";
import { sized } from "@/lib/img";

const FALLBACK = ["bg-accent-soft", "bg-chip", "bg-line", "bg-accent-soft"];

/** Tiny mosaic of a version (first idea big, up to 3 more) — timeline + compare thumbnails. */
export function MiniMosaic({
  ideas,
  size = 44,
  highlight,
}: {
  ideas: Idea[];
  size?: number;
  highlight?: Set<string>;
}) {
  const cells = ideas.slice(0, 4);
  return (
    <div
      className="grid shrink-0 gap-[2px] overflow-hidden rounded-lg bg-bg p-[2px]"
      style={{ width: size, height: size, gridTemplateColumns: "2fr 1fr", gridTemplateRows: "1fr 1fr 1fr" }}
    >
      {cells.map((idea, i) => (
        <div
          key={idea.idea_id}
          className={`relative overflow-hidden rounded-[3px] ${FALLBACK[i % 4]} ${i === 0 ? "row-span-3" : ""} ${
            highlight?.has(idea.idea_id) ? "ring-2 ring-inset ring-accent" : ""
          }`}
        >
          {idea.image?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={sized(idea.image.url, 240)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          )}
        </div>
      ))}
    </div>
  );
}
