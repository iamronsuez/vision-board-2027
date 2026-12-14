"use client";

import { useEffect, useRef, useState } from "react";
import { collageTiles, type Design, type Layout } from "@/lib/board";
import { iterate, type BoardVersion } from "@/lib/functions";
import { DEFAULT_DESIGN, DESIGN_ASPECTS, DESIGN_BGS } from "@/lib/collage-design";
import { FreeCollage, useRatios } from "@/components/collage/FreeCollage";
import { Chip } from "@/components/nova/NovaChat";

/** The board as a free collage: the owner drags, resizes and rotates; saved in layout.design. */
export function BoardCollage({
  boardId,
  layout,
  owner,
  editable,
  pending,
  lockedReason,
  onVersion,
  onError,
}: {
  boardId: string;
  layout: Layout | null;
  owner: boolean;
  editable: boolean;
  pending: boolean;
  lockedReason: string | null;
  onVersion: (v: BoardVersion) => void;
  onError: (msg: string) => void;
}) {
  const tiles = collageTiles(layout);
  const ratios = useRatios(tiles);
  const saved = layout?.design ?? null;

  // Optimistic design until the server's copy comes back.
  const [optimistic, setOptimistic] = useState<Design | null>(null);
  const savedKey = JSON.stringify(saved);
  useEffect(() => setOptimistic(null), [savedKey]);
  const design = optimistic ?? saved;
  const settings = { ...DEFAULT_DESIGN, ...(design ? { aspect: design.aspect, bg: design.bg, frame: design.frame, captions: design.captions } : {}) };

  const [status, setStatus] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const next = useRef<Design | null>(null);
  function save(d: Design) {
    setOptimistic(d);
    next.current = d;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const body = next.current;
      if (!body) return;
      setStatus("Guardando…");
      try {
        const res = await iterate({ board_id: boardId, op: "design", args: { design: body } });
        if (res?.version) onVersion(res.version);
        setStatus("Guardado ✓");
        setTimeout(() => setStatus(null), 1500);
      } catch (e) {
        setOptimistic(null);
        setStatus(null);
        onError(e instanceof Error ? e.message : String(e));
      }
    }, 450);
  }
  const setSetting = (p: Partial<Design>) => save({ ...settings, items: design?.items ?? [], ...p });

  // Canvas width: the column, capped so tall formats still fit on screen.
  const box = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCw(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const width = Math.min(cw, Math.round(780 * settings.aspect));

  return (
    <div className="mb-3">
      {owner && (
        <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <Row label="Fondo">
            {(Object.keys(DESIGN_BGS) as Design["bg"][]).map((b) => (
              <Chip key={b} disabled={!editable} on={settings.bg === b} onClick={() => setSetting({ bg: b })}>
                {DESIGN_BGS[b].label}
              </Chip>
            ))}
          </Row>
          <Row label="Fotos">
            <Chip disabled={!editable} on={settings.frame === "polaroid"} onClick={() => setSetting({ frame: "polaroid" })}>
              Polaroid
            </Chip>
            <Chip disabled={!editable} on={settings.frame === "foto"} onClick={() => setSetting({ frame: "foto" })}>
              Sin marco
            </Chip>
            <Chip disabled={!editable} on={settings.captions} onClick={() => setSetting({ captions: !settings.captions })}>
              Frases
            </Chip>
          </Row>
          <Row label="Formato">
            {DESIGN_ASPECTS.map((a) => (
              <Chip key={a.label} disabled={!editable} on={Math.abs(settings.aspect - a.value) < 0.01} onClick={() => setSetting({ aspect: a.value })}>
                {a.label}
              </Chip>
            ))}
          </Row>
          <Chip disabled={!editable || !design?.items.length} onClick={() => save({ ...settings, items: [] })}>
            ↺ Ordenar solo
          </Chip>
        </div>
      )}
      <div ref={box} className="flex w-full justify-center">
        {width > 0 && (
          <FreeCollage
            tiles={tiles}
            ratios={ratios}
            design={design}
            width={width}
            editable={owner && editable}
            pending={pending}
            onCommit={save}
          />
        )}
      </div>
      <p className="mt-2 min-h-5 text-center text-xs text-ink-muted">
        {status ??
          (owner
            ? (lockedReason ??
              "Arrastra las fotos para moverlas · ⤡ en la esquina para el tamaño · ⟳ arriba para girar. Así se ve en el muro y se imprime.")
            : "")}
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-[.06em] text-ink-muted">{label}</span>
      {children}
    </div>
  );
}
