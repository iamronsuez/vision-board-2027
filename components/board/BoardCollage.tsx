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

  // Size: as big as the window allows (width of the page, height of the viewport).
  const box = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(0);
  const [vp, setVp] = useState({ w: 1280, h: 800 });
  const [full, setFull] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCw(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [full]);
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  // Full screen: fixed overlay (+ the browser's fullscreen where available); Esc leaves.
  useEffect(() => {
    if (!full) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    const onFs = () => !document.fullscreenElement && setFull(false);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [full]);
  function enterFull() {
    setFull(true);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  const toolbarH = owner ? (vp.w < 860 ? 52 : 46) : 0;
  const width = full
    ? Math.floor(Math.min(vp.w - 24, (vp.h - toolbarH - 64) * settings.aspect))
    : Math.floor(Math.min(cw, Math.max(260, vp.h - toolbarH - 150) * settings.aspect));

  const toolbar = (
    <div className="flex items-center gap-x-4 gap-y-2 overflow-x-auto pb-1 text-sm max-[859px]:-mx-4 max-[859px]:px-4 min-[860px]:flex-wrap [&>*]:shrink-0">
      {owner && (
        <>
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
        </>
      )}
      <span className="flex-1" />
      {full ? (
        <button type="button" onClick={() => setFull(false)} className="h-9 rounded-pill bg-ink px-4 text-sm font-semibold text-bg">
          ✕ Salir
        </button>
      ) : (
        <button type="button" onClick={enterFull} className="h-9 rounded-pill bg-chip px-4 text-sm font-semibold hover:bg-accent-soft hover:text-accent">
          ⛶ Pantalla completa
        </button>
      )}
    </div>
  );

  const canvasEl =
    width > 0 ? (
      <FreeCollage
        tiles={tiles}
        ratios={ratios}
        design={design}
        width={width}
        editable={owner && editable}
        pending={pending}
        onCommit={save}
      />
    ) : null;

  const hint = (
    <p className="mt-2 min-h-5 text-center text-xs text-ink-muted">
      {status ??
        (owner
          ? (lockedReason ??
            "Arrastra las fotos para moverlas · ⤡ en la esquina para el tamaño · ⟳ arriba para girar. Así se ve en el muro y se imprime.")
          : "")}
    </p>
  );

  if (full)
    return (
      <div className="fixed inset-0 z-[70] flex flex-col bg-bg px-3 pt-3">
        {toolbar}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
          {canvasEl}
          {vp.h > vp.w * 1.2 && settings.aspect > 1.1 && (
            <p className="text-center text-sm text-ink-muted">📱↻ Gira el teléfono para verlo más grande{owner ? ", o elige formato Vertical" : ""}.</p>
          )}
        </div>
        {hint}
      </div>
    );

  return (
    <div>
      <div className="mb-2.5">{toolbar}</div>
      <div ref={box} className="flex w-full justify-center">
        {canvasEl}
      </div>
      {hint}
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
