"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createBoard } from "@/components/nova/create-board";

const NAME_KEY = "vb:remixName";

/**
 * "Usar de base": creates a new board of your own from this one (its current ideas, images
 * and style; someone else's personal photos aren't copied) and opens it to keep iterating.
 */
export function RemixButton({
  boardId,
  sourceName,
  own,
  eventId = null,
  className = "",
  label,
  autoOpen = false,
  up = false,
}: {
  boardId: string;
  sourceName: string;
  own: boolean;
  /** The copy lands in the same event as the source (null: a private board). */
  eventId?: string | null;
  className?: string;
  label?: string;
  /** Open on load when the URL has ?remix=1 (only one button per page should). */
  autoOpen?: boolean;
  /** On narrow screens open upwards (button in the bottom bar). */
  up?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Opened from the wall with ?remix=1: show the form straight away.
    if (autoOpen && new URLSearchParams(location.search).get("remix") === "1") setOpen(true);
    try {
      setName(own ? sourceName : (localStorage.getItem(NAME_KEY) ?? ""));
    } catch {
      /* private mode */
    }
  }, [own, sourceName, autoOpen]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  async function create() {
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem(NAME_KEY, n);
    } catch {
      /* private mode */
    }
    try {
      const { boardId: id, done } = await createBoard({ displayName: n, fromBoardId: boardId, eventId });
      await done; // copying is quick (images are reused); the new board opens complete
      router.push(`/board/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={own ? "Crea otro tablero partiendo de este" : "Crea tu propio tablero partiendo de este"}
        className={className}
      >
        {label ?? (own ? "⧉ Duplicar" : "⧉ Usar de base")}
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
          className={`absolute right-0 top-[calc(100%+8px)] z-50 w-[300px] rounded-[18px] border border-line bg-bg p-4 text-left shadow-[0_12px_40px_rgba(0,0,0,.18)] ${up ? "max-[859px]:fixed max-[859px]:inset-x-3 max-[859px]:bottom-[96px] max-[859px]:top-auto max-[859px]:w-auto" : "max-sm:left-0 max-sm:right-auto"}`}
        >
          <p className="text-[15px] font-semibold leading-snug">
            {own ? "Un tablero nuevo a partir de este" : `Tu tablero a partir del de ${sourceName}`}
          </p>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Copia sus ideas, imágenes y estilo. Después lo cambias como quieras con Nova.
            {!own && " Las fotos personales de la otra persona no se copian."}
          </p>
          <input
            ref={input}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tu nombre"
            className="mt-3 h-11 w-full rounded-[12px] border border-line bg-bg px-3 text-[15px] outline-none focus:border-accent"
          />
          {error && <p className="mt-2 text-xs text-accent">{error}</p>}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="h-10 px-3 text-sm text-ink-muted">
              Cancelar
            </button>
            <button
              disabled={!name.trim() || busy}
              className="h-10 rounded-pill bg-accent px-4 text-sm font-semibold text-accent-on disabled:opacity-40"
            >
              {busy ? "Creando…" : "Crear mi tablero"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
