"use client";

import { useState } from "react";
import { MAX_SNAPS, type Snap } from "@/lib/board";
import { iterate, type BoardVersion } from "@/lib/functions";
import { addSnaps, pickImages } from "@/lib/upload";
import { VImage } from "@/components/ui/v-image";

type Props = {
  boardId: string;
  snaps: Snap[];
  owner: boolean;
  /** Editing is off while viewing an older version or while a version is generating. */
  editable: boolean;
  onVersion: (v: BoardVersion) => void;
  /** Narrow side-panel variant (full-screen editor): 3 columns, no description. */
  compact?: boolean;
};

/**
 * "Tus fotos": the owner's own photos (family, places, themselves). They go into the wall's
 * collage and the print between the ideas, without counting as ideas.
 */
export function SnapsSection({ boardId, snaps, owner, editable, onVersion, compact }: Props) {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!owner && !snaps.length) return null;
  const canEdit = owner && editable && !status;

  function add() {
    const picking = pickImages(); // must open inside the click
    (async () => {
      const files = (await picking).slice(0, MAX_SNAPS - snaps.length);
      if (!files.length) return;
      setError(null);
      const { failed, error } = await addSnaps(boardId, files, setStatus, onVersion);
      if (failed) setError(failed === files.length ? (error ?? "No se pudo subir") : `${failed} no se pudieron subir: ${error}`);
      setStatus(null);
    })();
  }

  async function edit(snap_id: string, args: Record<string, unknown>, msg: string) {
    setError(null);
    setStatus(msg);
    try {
      const res = await iterate({ board_id: boardId, op: "snap", args: { snap_id, ...args } });
      if (res?.version) onVersion(res.version);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStatus(null);
    }
  }

  return (
    <section className={compact ? "mt-2" : "mt-6"}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={compact ? "text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted" : "text-[17px] font-semibold"}>
          Tus fotos <span className="text-sm font-normal text-ink-muted">· {snaps.length} de {MAX_SNAPS}</span>
        </h2>
        {owner && !compact && (
          <p className="text-xs text-ink-muted">Van al collage del muro y a la impresión, entre tus ideas. No cuentan como ideas.</p>
        )}
      </div>
      {error && <p className="mb-2 rounded-[14px] bg-accent-soft px-3 py-2 text-sm">{error}</p>}
      <div className={compact ? "grid grid-cols-3 gap-2" : "grid grid-cols-3 gap-2 sm:grid-cols-4 md:gap-3 min-[1180px]:grid-cols-6"}>
        {snaps.map((s) => (
          <figure key={s.snap_id} className="group relative">
            <div className="relative aspect-square overflow-hidden rounded-[12px] bg-chip">
              <VImage src={s.url} alt={s.caption || "Tu foto"} sizes="200px" />
              {canEdit && (
                <button
                  type="button"
                  aria-label="Quitar esta foto"
                  onClick={() => edit(s.snap_id, { action: "remove" }, "Quitando…")}
                  className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/55 text-sm text-white opacity-0 transition-opacity hover:bg-black/75 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  ✕
                </button>
              )}
            </div>
            {owner ? (
              <input
                key={s.caption}
                defaultValue={s.caption}
                maxLength={80}
                disabled={!canEdit}
                placeholder="Escribe una frase…"
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                onBlur={(e) => {
                  const v = e.currentTarget.value.trim();
                  if (v !== s.caption) edit(s.snap_id, { action: "caption", caption: v }, "Guardando…");
                }}
                className={`mt-1 w-full rounded-[8px] bg-transparent px-1 py-0.5 font-hand ${compact ? "text-[15px] leading-5" : "text-[19px] leading-6"} text-ink outline-none placeholder:text-ink-muted/60 focus:bg-surface-soft`}
              />
            ) : (
              s.caption && <figcaption className="mt-1 px-1 font-hand text-[19px] leading-6">{s.caption}</figcaption>
            )}
          </figure>
        ))}
        {owner && snaps.length < MAX_SNAPS && (
          <button
            type="button"
            onClick={add}
            disabled={!canEdit}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[12px] border-2 border-dashed border-line p-2 text-center text-sm font-semibold text-ink-muted hover:border-accent hover:text-accent disabled:opacity-50"
          >
            {status ?? (
              <>
                <span className="text-2xl">📷</span>
                {snaps.length ? "Agregar más" : compact ? "Agregar" : "Agregar fotos tuyas"}
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
