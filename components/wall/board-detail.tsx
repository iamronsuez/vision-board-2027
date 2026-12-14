"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { ideasOf, tilesOf, type BoardRow, type VersionRow } from "./data";
import { VersionThumb } from "./mini-mosaic";
import { COLLAGE_MODES, Collage, DESIGN_MODE, type CollageMode } from "./collage/collages";
import type { Layout } from "@/lib/board";
import { ratioProbeSrc } from "@/components/ui/v-image";
import { ideaSrc } from "./data";

const MODE_KEY = "vb-detail-collage";
const DEFAULT_RATIO = 4 / 3; // FLUX output (landscape_4_3) until the real size is known

type Props = {
  board: BoardRow;
  /** This browser created the board → "Editar" instead of "Ver tablero". */
  canEdit?: boolean;
  versions: VersionRow[]; // every version of this board, any order
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
};

/** Full-screen detail of one board over the cork: ideas large, affirmations, version history, QR to open it. */
export function BoardDetail({ board, canEdit = false, versions, onClose, onPrev, onNext }: Props) {
  const history = useMemo(() => [...versions].sort((a, b) => a.n - b.n), [versions]);
  const head = history.find((v) => v.id === board.head_version_id) ?? history[history.length - 1];
  const [viewId, setViewId] = useState<string | null>(null); // null = follow head (live)
  const shown = (viewId && history.find((v) => v.id === viewId)) || head;
  const ideas = ideasOf(shown);
  const tiles = useMemo(() => tilesOf(shown), [shown]);
  const [url, setUrl] = useState<string | null>(null);

  // Collage proposal, remembered on this screen.
  const [mode, setMode] = useState<CollageMode>("galeria");
  useEffect(() => {
    const saved = localStorage.getItem(MODE_KEY) as CollageMode | null;
    if (saved && COLLAGE_MODES.some((m) => m.id === saved)) setMode(saved);
  }, []);
  const pickMode = (m: CollageMode) => {
    setMode(m);
    if (m !== "diseno") localStorage.setItem(MODE_KEY, m);
  };
  // A board its owner arranged by hand opens in "Mi diseño".
  const design = (shown?.layout as unknown as Layout | null)?.design ?? null;
  const hasDesign = !!design;
  useEffect(() => {
    if (hasDesign) setMode("diseno");
    else setMode((m) => (m === "diseno" ? ((localStorage.getItem(MODE_KEY) as CollageMode | null) ?? "galeria") : m));
  }, [board.id, hasDesign]);
  const modes = hasDesign ? [DESIGN_MODE, ...COLLAGE_MODES] : COLLAGE_MODES;

  // Native aspect ratio of every photo (we lay out around it instead of cropping).
  const [ratioBySrc, setRatioBySrc] = useState<Record<string, number>>({});
  const requested = useRef(new Set<string>());
  useEffect(() => {
    for (const idea of tiles) {
      const src = ideaSrc(idea);
      if (!src || requested.current.has(src)) continue;
      requested.current.add(src);
      const im = new Image();
      im.onload = () => {
        if (im.naturalWidth && im.naturalHeight)
          setRatioBySrc((m) => ({ ...m, [src]: im.naturalWidth / im.naturalHeight }));
      };
      im.src = ratioProbeSrc(src);
    }
  }, [tiles]);
  const ratios = tiles.map((idea) => {
    const src = ideaSrc(idea);
    return (src && ratioBySrc[src]) || DEFAULT_RATIO;
  });

  // Space available for the collage.
  const hasIdeas = ideas.length > 0;
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setBox({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasIdeas]);

  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
    setUrl(`${base.replace(/\/$/, "")}/board/${board.id}`);
    setViewId(null);
  }, [board.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") onPrev?.();
      else if (e.key === "ArrowRight") onNext?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onPrev, onNext]);

  const isOld = !!shown && !!head && shown.id !== head.id;

  return (
    <div
      role="dialog"
      aria-modal
      aria-label={`Tablero de ${board.display_name}`}
      className="wall-fade-in fixed inset-0 z-50 flex items-center justify-center bg-[rgba(34,26,20,.62)] p-3 backdrop-blur-[3px] md:px-16 md:py-10"
      onClick={onClose}
    >
      {onPrev && (
        <NavButton side="left" onClick={onPrev} label="Tablero anterior" />
      )}
      {onNext && (
        <NavButton side="right" onClick={onNext} label="Tablero siguiente" />
      )}
      <div
        className="flex h-full max-h-[1000px] w-full max-w-[1500px] flex-col overflow-hidden rounded-[6px] bg-[#FFFFFF] shadow-[0_24px_60px_rgba(0,0,0,.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <header className="flex shrink-0 items-start gap-4 border-b border-[#EFE8E2] px-5 pb-4 pt-5 md:gap-6 md:px-8 md:pt-6">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-hand text-[36px] leading-[38px] text-[#2A1E16] md:text-[52px] md:leading-[52px]">
              El 2027 de {board.display_name}
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-[#6B5747]">
              {shown && (
                <span className="rounded-full bg-[#F7EEE9] px-3 py-0.5 font-semibold text-[#B9543C]">
                  v{shown.n} · {shown.label}
                </span>
              )}
              <span>
                {ideas.length} {ideas.length === 1 ? "idea" : "ideas"} · {history.length}{" "}
                {history.length === 1 ? "versión" : "versiones"}
              </span>
              {isOld && (
                <button className="font-semibold text-[#E2765C] underline" onClick={() => setViewId(null)}>
                  Ver la versión actual
                </button>
              )}
            </p>
            <BoardLinks id={board.id} canEdit={canEdit} mode={mode} className="mt-3 flex sm:hidden" />
          </div>
          <BoardLinks id={board.id} canEdit={canEdit} mode={mode} className="hidden shrink-0 self-center sm:flex" />
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className="hidden shrink-0 items-center gap-3 text-right xl:flex">
              <span className="text-[13px] leading-4 text-[#6B5747]">
                Escanea para
                <br />
                abrir este tablero
              </span>
              <span className="rounded-[8px] bg-[#FAF7F4] p-1.5">
                <QRCodeSVG value={url} size={76} bgColor="#FAF7F4" fgColor="#221A14" level="M" />
              </span>
            </a>
          )}
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F4EFEA] text-[22px] leading-none text-[#2A1E16] hover:bg-[#EADFD6]"
          >
            ×
          </button>
        </header>

        {/* collage proposals */}
        <nav className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#EFE8E2] px-5 py-2.5 md:px-8">
          <span className="mr-2 shrink-0 text-[12px] font-semibold uppercase tracking-[.08em] text-[#9C8B7E]">
            Collage
          </span>
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => pickMode(m.id)}
              title={m.hint}
              className={`shrink-0 rounded-full px-3.5 py-1 text-[14px] font-medium transition-colors ${
                mode === m.id ? "bg-[#221A14] text-[#FFFFFF]" : "text-[#4A3A2E] hover:bg-[#F4EFEA]"
              }`}
            >
              {m.label}
            </button>
          ))}
          <span className="ml-3 hidden truncate text-[13px] text-[#9C8B7E] lg:inline">
            {modes.find((m) => m.id === mode)?.hint}
          </span>
        </nav>

        {/* ideas */}
        <div
          className={`relative min-h-0 flex-1 overflow-auto px-5 py-5 md:px-8 md:py-6 ${
            mode === "collage" ? "bg-[#D2B48F]" : ""
          }`}
          style={
            mode === "collage"
              ? {
                  background:
                    "radial-gradient(rgba(0,0,0,.08) 1px, transparent 1.6px) 0 0 / 7px 7px, radial-gradient(ellipse at 50% 40%, #D8B995 0%, #C9A27E 70%, #BD946C 100%)",
                }
              : undefined
          }
        >
          {ideas.length === 0 ? (
            <p className="grid h-full place-items-center font-hand text-[36px] text-[#9C8B7E]">
              Imaginando su 2027…
            </p>
          ) : (
            <div ref={boxRef} className="h-full min-h-[300px]">
              {box && (
                <Collage
                  key={mode}
                  mode={mode}
                  ideas={tiles}
                  ratios={ratios}
                  design={design}
                  box={box}
                  pending={shown?.status === "pending"}
                />
              )}
            </div>
          )}
        </div>

        {/* history */}
        {history.length > 1 && (
          <footer className="flex shrink-0 items-center gap-4 overflow-x-auto border-t border-[#EFE8E2] bg-[#FBF8F5] px-5 py-3 md:px-8">
            <span className="shrink-0 text-[13px] font-semibold uppercase tracking-[.08em] text-[#9C8B7E]">
              Evolución
            </span>
            {history.map((v) => {
              const current = v.id === shown?.id;
              return (
                <button
                  key={v.id}
                  onClick={() => setViewId(v.id === head?.id ? null : v.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left transition-colors ${
                    current ? "bg-[#FFFFFF] shadow-[0_1px_4px_rgba(0,0,0,.12)]" : "hover:bg-[#F1EAE4]"
                  }`}
                >
                  <VersionThumb ideas={ideasOf(v)} current={current} size={30} />
                  <span className="text-[13px] leading-4">
                    <b className="text-[#221A14]">v{v.n}</b>
                    <span className="block max-w-[160px] truncate text-[#6B5747]">{v.label}</span>
                  </span>
                </button>
              );
            })}
          </footer>
        )}
      </div>
    </div>
  );
}

function NavButton({ side, onClick, label }: { side: "left" | "right"; onClick: () => void; label: string }) {
  return (
    <button
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`absolute top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-[rgba(255,255,255,.9)] text-[26px] leading-none text-[#2A1E16] shadow-[0_6px_16px_rgba(0,0,0,.3)] hover:bg-[#FFFFFF] md:grid ${
        side === "left" ? "left-1 md:left-2" : "right-1 md:right-2"
      }`}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}

/** Open the board itself or its print studio; both link back to the wall (?from=wall). */
function BoardLinks({ id, canEdit, mode, className }: { id: string; canEdit: boolean; mode: CollageMode; className: string }) {
  const pill = "inline-flex h-10 items-center justify-center rounded-full px-4 text-[14px] font-semibold";
  return (
    <div className={`gap-2 ${className}`}>
      <Link href={`/board/${id}?from=wall`} className={`${pill} bg-[#F4EFEA] text-[#2A1E16] hover:bg-[#EADFD6]`}>
        {canEdit ? "✎ Editar" : "Ver tablero"}
      </Link>
      <Link
        href={`/board/${id}?from=wall&remix=1`}
        title="Crea tu propio tablero partiendo de este"
        className={`${pill} bg-[#F4EFEA] text-[#2A1E16] hover:bg-[#EADFD6]`}
      >
        ⧉ Usar de base
      </Link>
      <Link href={`/board/${id}/imprimir?from=wall&diseno=${mode}`} className={`${pill} bg-[#E2765C] text-[#FFFFFF] hover:bg-[#D2654B]`}>
        🖨 Imprimir
      </Link>
    </div>
  );
}
