"use client";

import type { BoardVersion } from "@/lib/functions";
import { sized } from "@/lib/img";
import type { Idea } from "@/lib/board";
import { ideasOf } from "./use-board";

function differs(a: Idea | undefined, b: Idea) {
  if (!a) return true;
  return (
    a.image?.url !== b.image?.url ||
    a.photo?.url !== b.photo?.url ||
    a.affirmation !== b.affirmation ||
    a.locked !== b.locked
  );
}

function Side({ v, changed }: { v: BoardVersion; changed: Set<string> }) {
  const ideas = ideasOf(v);
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-2 text-sm">
        <b>v{v.n}</b> <span className="text-ink-muted">· {v.label}</span>
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {ideas.map((idea, i) => (
          <div
            key={idea.idea_id}
            className={`relative aspect-[4/3] overflow-hidden rounded-[10px] bg-chip ${
              i === 0 ? "col-span-2" : ""
            } ${changed.has(idea.idea_id) ? "outline outline-[3px] outline-offset-2 outline-accent" : ""}`}
          >
            {idea.image?.url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={sized(idea.image.url, 480)} alt="" className="absolute inset-0 h-full w-full object-cover" />
            )}
            <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-b from-transparent to-black/55 px-2 pb-1 pt-4 text-[10px] font-medium text-white">
              {idea.area}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CompareView({ a, b, onClose }: { a: BoardVersion; b: BoardVersion; onClose: () => void }) {
  const [older, newer] = a.n <= b.n ? [a, b] : [b, a];
  const oldIdeas = new Map(ideasOf(older).map((i) => [i.idea_id, i]));
  const newIdeas = ideasOf(newer);
  const changed = new Set(newIdeas.filter((i) => differs(oldIdeas.get(i.idea_id), i)).map((i) => i.idea_id));
  const removed = [...oldIdeas.keys()].filter((id) => !newIdeas.some((i) => i.idea_id === id)).length;
  const addedStyles = newer.modifiers.filter((m) => !older.modifiers.includes(m));

  return (
    <section className="rounded-panel bg-surface-soft p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[15px] font-semibold">
          Comparar v{older.n} y v{newer.n}
        </h3>
        <button type="button" onClick={onClose} className="h-9 rounded-pill bg-chip px-3.5 text-sm font-medium">
          Cerrar
        </button>
      </div>
      <div className="flex gap-3">
        <Side v={older} changed={new Set()} />
        <Side v={newer} changed={changed} />
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        <span className="mr-1 inline-block h-2 w-2 rounded-full bg-accent align-middle" />
        {changed.size} {changed.size === 1 ? "idea cambió" : "ideas cambiaron"}
        {removed ? ` · ${removed} quitada${removed > 1 ? "s" : ""}` : ""}
        {addedStyles.length ? ` · estilos añadidos: ${addedStyles.join(", ")}` : ""}
      </p>
    </section>
  );
}
