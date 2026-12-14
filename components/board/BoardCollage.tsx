"use client";

import { useEffect, useRef, useState } from "react";
import { collageTiles, type Design, type Layout } from "@/lib/board";
import { iterate, type BoardVersion } from "@/lib/functions";
import { DEFAULT_DESIGN, DESIGN_ASPECTS, DESIGN_BGS, resolveDesign } from "@/lib/collage-design";
import { ideaSrc } from "@/components/wall/data";
import { sized } from "@/lib/img";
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
  onIdeaAction,
  onSelectIdea,
  photosPanel,
  novaPanel,
}: {
  boardId: string;
  layout: Layout | null;
  owner: boolean;
  editable: boolean;
  pending: boolean;
  lockedReason: string | null;
  onVersion: (v: BoardVersion) => void;
  onError: (msg: string) => void;
  /** Editor: quick actions on the selected idea. */
  onIdeaAction?: (ideaId: string, op: "regenerate" | "swap_photo") => void;
  /** The selected tile when it's an idea (Nova then works on it), else null. */
  onSelectIdea?: (ideaId: string | null) => void;
  /** Full-screen editor side panels: own photos (left, under the layers) and Nova (right). */
  photosPanel?: React.ReactNode;
  novaPanel?: React.ReactNode;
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

  // Layers: one per tile, top first; the selection is shared with the canvas.
  const [sel, setSel] = useState<string | null>(null);
  const select = (id: string | null) => {
    setSel(id);
    onSelectIdea?.(id && !id.startsWith("snap:") ? id : null);
  };
  const ids = tiles.map((t) => t.idea_id);
  const current = resolveDesign(ids, ratios, design);
  const zOf = new Map(current.items.map((it) => [it.id, it.z]));
  const layers = [...tiles].sort((a, b) => (zOf.get(b.idea_id) ?? 0) - (zOf.get(a.idea_id) ?? 0));
  function restack(id: string, to: "front" | "back") {
    const order = [...current.items].sort((a, b) => a.z - b.z).filter((it) => it.id !== id);
    const me = current.items.find((it) => it.id === id);
    if (!me) return;
    if (to === "front") order.push(me);
    else order.unshift(me);
    save({ ...current, items: order.map((it, z) => ({ ...it, z })) });
  }
  function straighten(id: string) {
    save({ ...current, items: current.items.map((it) => (it.id === id ? { ...it, r: 0 } : it)) });
  }
  const selTile = tiles.find((t) => t.idea_id === sel) ?? null;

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
  const [panels, setPanels] = useState({ left: true, right: true });
  function enterFull() {
    const wide = window.innerWidth >= 1100;
    setPanels({ left: wide, right: wide });
    setFull(true);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  const toolbarH = owner ? (vp.w < 860 ? 52 : 46) : 0;
  const wideEditor = vp.w >= 1100;
  const dock = owner && wideEditor ? (panels.left ? 272 : 0) + (panels.right ? 332 : 0) : 0;
  const width = full
    ? Math.floor(Math.min(vp.w - 24 - dock, (vp.h - toolbarH - 64) * settings.aspect))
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
      {full && owner && (
        <>
          <Chip on={panels.left} onClick={() => setPanels((p) => ({ left: !p.left, right: wideEditor && p.right }))}>
            🗂 Capas y fotos
          </Chip>
          <Chip on={panels.right} onClick={() => setPanels((p) => ({ left: wideEditor && p.left, right: !p.right }))}>
            ✨ Nova
          </Chip>
        </>
      )}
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
        selected={sel}
        onSelect={select}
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

  const panelCls = (side: "left" | "right") =>
    `flex min-h-0 shrink-0 flex-col overflow-y-auto rounded-panel bg-surface-soft p-3 ${side === "left" ? "w-[260px]" : "w-[320px]"} ${
      wideEditor ? "" : `absolute bottom-3 top-0 z-20 shadow-[0_12px_40px_rgba(0,0,0,.25)] ${side === "left" ? "left-0" : "right-0"}`
    }`;
  const leftPanel = owner && panels.left && (
    <aside className={panelCls("left")}>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">Capas · {tiles.length}</h3>
      <ul className="flex flex-col gap-1">
        {layers.map((t) => {
          const on = t.idea_id === sel;
          const src = ideaSrc(t);
          return (
            <li key={t.idea_id}>
              <button
                type="button"
                onClick={() => select(on ? null : t.idea_id)}
                className={`flex w-full items-center gap-2 rounded-[10px] p-1.5 text-left text-[13px] leading-4 ${on ? "bg-accent-soft" : "hover:bg-chip"}`}
              >
                <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-[6px] bg-chip">
                  {src && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={sized(src, 96)} alt="" className="h-full w-full object-cover" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-medium">{t.title || t.affirmation || "Tu foto"}</span>
                  <span className="text-[11px] text-ink-muted">{t.snap ? "Tu foto" : t.area}</span>
                </span>
              </button>
              {on && (
                <div className="mb-1 mt-1 grid grid-cols-2 gap-1 pl-1">
                  <LayerBtn disabled={!editable} onClick={() => restack(t.idea_id, "front")}>⬆ Al frente</LayerBtn>
                  <LayerBtn disabled={!editable} onClick={() => restack(t.idea_id, "back")}>⬇ Atrás</LayerBtn>
                  <LayerBtn disabled={!editable} onClick={() => straighten(t.idea_id)}>⟲ Enderezar</LayerBtn>
                  {!t.snap && onIdeaAction && (
                    <>
                      <LayerBtn disabled={!editable || t.locked} onClick={() => onIdeaAction(t.idea_id, "regenerate")}>↻ Otra imagen</LayerBtn>
                      <LayerBtn disabled={!editable || t.locked} onClick={() => onIdeaAction(t.idea_id, "swap_photo")}>⇄ Otra foto</LayerBtn>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {photosPanel && <div className="mt-2 border-t border-line pt-1">{photosPanel}</div>}
    </aside>
  );
  const rightPanel = owner && panels.right && novaPanel && (
    <aside className={panelCls("right")}>
      {selTile && !selTile.snap && (
        <p className="mb-2 rounded-[10px] bg-accent-soft px-2.5 py-1.5 text-xs">
          Nova trabaja sobre <b>{selTile.title}</b>. Toca el fondo del collage para volver a todo el tablero.
        </p>
      )}
      {novaPanel}
    </aside>
  );

  if (full)
    return (
      <div className="fixed inset-0 z-[70] flex flex-col bg-bg px-3 pt-3">
        {toolbar}
        <div className="relative flex min-h-0 flex-1 gap-3 pt-1">
          {leftPanel}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-3">
          {canvasEl}
          {vp.h > vp.w * 1.2 && settings.aspect > 1.1 && (
            <p className="text-center text-sm text-ink-muted">📱↻ Gira el teléfono para verlo más grande{owner ? ", o elige formato Vertical" : ""}.</p>
          )}
          </div>
          {rightPanel}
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

function LayerBtn({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className="rounded-full bg-chip px-2 py-1 text-left text-xs font-medium hover:bg-accent-soft disabled:opacity-45"
    >
      {children}
    </button>
  );
}
