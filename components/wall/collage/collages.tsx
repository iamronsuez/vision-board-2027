"use client";

import { VImage } from "@/components/ui/v-image";
import { useEffect, useState } from "react";
import type { Design, Idea } from "@/lib/board";
import { FreeCollage } from "@/components/collage/FreeCollage";
import { PhotoCredit } from "@/components/board/IdeaCard";
import { sized } from "@/lib/img";
import { ideaSrc } from "../data";
import { hashUnit, justify } from "./justify";

export type CollageMode = "diseno" | "galeria" | "collage" | "mosaico" | "foco";
export const DESIGN_MODE = { id: "diseno" as CollageMode, label: "Mi diseño", hint: "El collage tal como lo armó su dueño" };
export const COLLAGE_MODES: { id: CollageMode; label: string; hint: string }[] = [
  { id: "galeria", label: "Galería", hint: "Filas justificadas, cada foto en su proporción" },
  { id: "collage", label: "Collage", hint: "Polaroids pegadas con cinta sobre corcho" },
  { id: "mosaico", label: "Mosaico", hint: "Columnas tipo Pinterest" },
  { id: "foco", label: "Foco", hint: "Una idea a la vez, para presentar" },
];

const FALLBACK = ["#E2765C", "#F1ECE7", "#D9C2AA", "#C9A27E", "#EFEAE5"];
export const detailSrc = (idea: Idea) => sized(ideaSrc(idea), 1024);

type Props = {
  ideas: Idea[];
  ratios: number[]; // width / height per idea (native)
  box: { w: number; h: number };
  pending: boolean;
};

export function Collage({ mode, design, ...p }: Props & { mode: CollageMode; design?: Design | null }) {
  if (mode === "diseno") {
    const aspect = design?.aspect ?? 1.5;
    const w = Math.floor(Math.min(p.box.w, (isNarrow(p.box) ? Infinity : p.box.h) * aspect));
    return (
      <div className="flex min-h-full items-center justify-center">
        <FreeCollage tiles={p.ideas} ratios={p.ratios} design={design} width={w} pending={p.pending} />
      </div>
    );
  }
  if (mode === "collage") return <PolaroidCollage {...p} />;
  if (mode === "mosaico") return <MasonryCollage {...p} />;
  if (mode === "foco") return <FocusCollage {...p} />;
  return <GalleryCollage {...p} />;
}

/** Image at an exact size whose aspect equals the photo's, so nothing is cropped. */
function Photo({ idea, i, w, h, pending, rounded = 4 }: { idea: Idea; i: number; w?: number; h?: number; pending: boolean; rounded?: number }) {
  return (
    <div
      className="relative overflow-hidden"
      style={{ width: w, height: h, borderRadius: rounded, background: FALLBACK[i % FALLBACK.length] }}
    >
      <VImage src={ideaSrc(idea)} alt={idea.title} sizes={w ? `${Math.round(w)}px` : "50vw"} eager />
      {pending && <div className="vb-shimmer absolute inset-0" />}
    </div>
  );
}

function AreaTag({ area, className = "" }: { area: string; className?: string }) {
  if (!area) return null;
  return (
    <span
      className={`rounded-full bg-[rgba(255,255,255,.92)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[.08em] text-[#B9543C] ${className}`}
    >
      {area}
    </span>
  );
}

/** Unsplash/Openverse attribution, light on dark over the photo. */
function CreditOverlay({ idea }: { idea: Idea }) {
  if (!idea.photo?.credit || ideaSrc(idea) !== idea.photo.url) return null;
  return (
    <span className="pointer-events-auto absolute bottom-1.5 right-1.5 max-w-[90%] truncate rounded-full bg-[rgba(0,0,0,.45)] px-2 py-0.5 [&_a]:!text-[#FFFFFF] [&_p]:!text-[11px] [&_p]:!text-[rgba(255,255,255,.85)]">
      <PhotoCredit idea={idea} />
    </span>
  );
}

const isNarrow = (box: { w: number }) => box.w < 720;

/* ── 1. Galería: justified rows, caption under each photo ─────────────────────────── */
function GalleryCollage({ ideas, ratios, box, pending }: Props) {
  const CAPTION = 82;
  const rows = justify(ratios, box.w, isNarrow(box) ? Infinity : box.h, {
    gap: 20,
    rowGap: 22,
    padX: 0,
    extraY: CAPTION,
    maxRowH: ideas.length === 1 ? box.h - CAPTION : box.h * 0.72,
  });
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-[22px]">
      {rows.map((row, r) => (
        <div key={r} className="flex gap-5">
          {row.items.map(({ i, w, h }) => {
            const idea = ideas[i];
            return (
              <figure key={idea.idea_id ?? i} style={{ width: w }}>
                <div className="relative">
                  <Photo idea={idea} i={i} w={w} h={h} pending={pending} />
                  <AreaTag area={idea.area} className="absolute left-2.5 top-2.5" />
                  <CreditOverlay idea={idea} />
                </div>
                <figcaption className="pt-2" style={{ height: CAPTION }}>
                  {idea.title && <p className="truncate text-[15px] font-semibold leading-5 text-[#221A14]">{idea.title}</p>}
                  <p className="line-clamp-2 font-hand text-[22px] leading-[24px] text-[#4A3A2E]">{idea.affirmation}</p>
                </figcaption>
              </figure>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ── 2. Collage: polaroids taped on cork, tilted, native aspect inside the frame ──── */
function PolaroidCollage({ ideas, ratios, box, pending }: Props) {
  const PAD = 12;
  const LIP = 76;
  const rows = justify(ratios, box.w - 24, isNarrow(box) ? Infinity : box.h - 24, {
    gap: 30,
    rowGap: 34,
    padX: PAD,
    extraY: PAD + LIP,
    maxRowH: ideas.length === 1 ? box.h - PAD - LIP - 24 : box.h * 0.66,
  });
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-[34px] py-3">
      {rows.map((row, r) => (
        <div key={r} className="flex items-center gap-[30px]">
          {row.items.map(({ i, w, h }) => {
            const idea = ideas[i];
            const key = idea.idea_id ?? String(i);
            const tilt = hashUnit(key) * 2.6;
            const dy = hashUnit(key, 7) * 8;
            const tape = hashUnit(key, 3) * 9;
            return (
              <figure
                key={key}
                className="relative bg-[#FFFFFF] transition-transform duration-300 hover:z-10 hover:!rotate-0 hover:scale-[1.03]"
                style={{
                  padding: PAD,
                  paddingBottom: 0,
                  transform: `translateY(${dy}px) rotate(${tilt}deg)`,
                  boxShadow: "0 12px 24px rgba(60,35,15,.30), 0 2px 4px rgba(0,0,0,.12)",
                }}
              >
                {/* washi tape */}
                <span
                  aria-hidden
                  className="absolute left-1/2 top-[-12px] z-10 h-[26px] w-[92px] -translate-x-1/2"
                  style={{
                    transform: `translateX(-50%) rotate(${tape}deg)`,
                    background: i % 2 ? "rgba(226,118,92,.55)" : "rgba(246,226,170,.75)",
                    boxShadow: "0 1px 2px rgba(0,0,0,.12)",
                  }}
                />
                <div className="relative">
                  <Photo idea={idea} i={i} w={w} h={h} pending={pending} rounded={1} />
                  <CreditOverlay idea={idea} />
                </div>
                <figcaption className="flex flex-col justify-center px-1 text-center" style={{ height: LIP, width: w }}>
                  <p className="line-clamp-2 font-hand text-[24px] leading-[25px] text-[#2A1E16]">
                    {idea.affirmation || idea.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold uppercase tracking-[.1em] text-[#B9543C]">
                    {idea.area}
                  </p>
                </figcaption>
              </figure>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* ── 3. Mosaico: masonry columns, photos at natural height ────────────────────────── */
function MasonryCollage({ ideas, ratios, box, pending }: Props) {
  const n = ideas.length;
  const cols = isNarrow(box) ? 1 : n <= 2 ? n : n === 4 ? 2 : n >= 8 && box.w > 1300 ? 4 : 3;
  return (
    <div className="mx-auto gap-5" style={{ columnCount: cols, maxWidth: cols <= 2 ? 1000 : undefined }}>
      {ideas.map((idea, i) => (
        <figure key={idea.idea_id ?? i} className="mb-5 break-inside-avoid overflow-hidden rounded-[8px] bg-[#FBF8F5]">
          <div className="relative">
            {/* width 100%, height from the image itself */}
            <div
              className="relative overflow-hidden"
              style={{ background: FALLBACK[i % FALLBACK.length], aspectRatio: String(ratios[i] ?? 4 / 3) }}
            >
              <VImage src={ideaSrc(idea)} alt={idea.title} sizes={cols === 1 ? "90vw" : `${Math.round(100 / cols)}vw`} eager />
              {pending && <div className="vb-shimmer absolute inset-0" />}
            </div>
            <AreaTag area={idea.area} className="absolute left-2.5 top-2.5" />
            <CreditOverlay idea={idea} />
          </div>
          <figcaption className="px-3.5 pb-3 pt-2.5">
            {idea.title && <p className="text-[15px] font-semibold leading-5 text-[#221A14]">{idea.title}</p>}
            <p className="mt-0.5 font-hand text-[22px] leading-[24px] text-[#4A3A2E]">{idea.affirmation}</p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/* ── 4. Foco: one idea at a time, whole photo, big affirmation; auto-advances ───── */
function FocusCollage({ ideas, ratios, box, pending }: Props) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const idx = Math.min(at, ideas.length - 1);
  useEffect(() => {
    if (paused || ideas.length < 2) return;
    const t = setInterval(() => setAt((a) => (a + 1) % ideas.length), 6500);
    return () => clearInterval(t);
  }, [paused, ideas.length]);

  const narrow = isNarrow(box);
  const SIDE = narrow ? 0 : 380;
  const THUMBS = 76;
  const availW = box.w - SIDE - (narrow ? 0 : 36);
  const availH = (narrow ? box.w * 1.1 : box.h) - THUMBS;
  const r = ratios[idx] ?? 4 / 3;
  const w = Math.floor(Math.min(availW, availH * r));
  const h = Math.floor(w / r);
  const idea = ideas[idx];

  return (
    <div
      className={`flex flex-col ${narrow ? "" : "h-full"}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={`flex gap-9 ${narrow ? "flex-col" : "min-h-0 flex-1 items-center"}`}>
        <div className="flex flex-1 justify-center" style={{ minWidth: 0 }}>
          <div className="relative" key={idx}>
            <Photo idea={idea} i={idx} w={w} h={h} pending={pending} rounded={6} />
            <CreditOverlay idea={idea} />
          </div>
        </div>
        <div className="wall-fade-in shrink-0" key={`t${idx}`} style={{ width: narrow ? undefined : SIDE }}>
          <AreaTag area={idea.area} className="!bg-[#F7EEE9]" />
          <p className="mt-3 text-[24px] font-semibold leading-8 text-[#221A14]">{idea.title}</p>
          <p className="mt-2 font-hand text-[40px] leading-[42px] text-[#4A3A2E]">{idea.affirmation}</p>
          <p className="mt-4 text-[13px] text-[#9C8B7E]">
            {idx + 1} / {ideas.length}
            {!paused && ideas.length > 1 ? " · pasa sola" : ""}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap justify-center gap-2 pt-4" style={{ minHeight: THUMBS }}>
        {ideas.map((it, i) => (
          <button
            key={it.idea_id ?? i}
            onClick={() => setAt(i)}
            aria-label={it.title}
            className={`h-[52px] overflow-hidden rounded-[4px] transition-opacity ${
              i === idx ? "opacity-100 outline outline-2 outline-offset-2 outline-[#E2765C]" : "opacity-55 hover:opacity-90"
            }`}
            style={{ width: Math.round(52 * (ratios[i] ?? 4 / 3)), background: FALLBACK[i % FALLBACK.length] }}
          >
            {detailSrc(it) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={sized(ideaSrc(it), 160)} alt="" className="h-full w-full object-cover" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
