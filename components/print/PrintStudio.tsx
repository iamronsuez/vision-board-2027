"use client";
// Print studio: lay out a board for Canon photo printers (SELPHY postcard, L, card, square;
// PIXMA 13×18 / A4). Collage = every idea on one sheet, filled edge to edge; Recuadros =
// polaroid-style frames, 1/2/4 per sheet with cut lines. Prints through the browser at the
// exact paper size, or downloads 300 ppp JPGs for the SELPHY app / a memory card.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { Chip } from "@/components/nova/NovaChat";
import { useBoard } from "@/components/board/use-board";
import { ideaSrc } from "@/components/wall/data";
import { addSnaps, pickImages } from "@/lib/upload";
import { sized } from "@/lib/img";
import { MAX_SNAPS, collageTiles, type Idea, type Layout } from "@/lib/board";
import {
  buildSheets,
  FRAMES,
  PAPERS,
  type FrameId,
  type PrintOptions,
  type PrintPhoto,
  type Sheet,
  type Template,
  WALL_TEMPLATES,
} from "@/lib/print/layout";
import { drawSheet, loadFonts, loadImages, renderSheet, type Fonts, type Images } from "@/lib/print/render";

const PREFS_KEY = "vb-print-2"; // v2: "collage" now means the wall's polaroid collage

const DESIGNS: { id: Template; label: string; hint: string }[] = [
  { id: "libre", label: "Mi diseño", hint: "Tu collage tal como lo armaste en el tablero, arrastrando las fotos." },
  { id: "galeria", label: "Galería", hint: "Como en el muro: filas con cada foto entera y su frase debajo." },
  { id: "collage", label: "Collage", hint: "Como en el muro: polaroids pegadas con cinta sobre corcho." },
  { id: "mosaico", label: "Mosaico", hint: "Como en el muro: columnas tipo Pinterest." },
  { id: "relleno", label: "Llenar hoja", hint: "Todas las ideas de borde a borde, ordenadas solas para llenar la hoja." },
  { id: "recuadros", label: "Recuadros", hint: "Cada idea en su marco con la frase, listas para recortar." },
];

/** The photo set into an idea's generated image (as on the board card), if any. */
const insetOf = (i: Idea) => (i.image?.url && i.photo?.url ? i.photo.url : null);
type Prefs = Omit<PrintOptions, "paper" | "name" | "seed"> & { paperId: string };
const DEFAULTS: Prefs = {
  paperId: "postal",
  landscape: true,
  template: "collage",
  perSheet: 1,
  frame: "blanco",
  phrases: true,
  header: true,
  insets: true,
};

export function PrintStudio({ boardId }: { boardId: string }) {
  const { board, head, isOwner, loading, notFound, applyVersion } = useBoard(boardId);
  // Ideas plus the owner's own photos, in collage order (the print matches the wall).
  const layout = head?.layout as unknown as Layout | null;
  const ideas = useMemo(() => collageTiles(layout), [layout]);
  const snapCount = layout?.snaps?.length ?? 0;
  const hasDesign = !!layout?.design;
  const designDefaulted = useRef(false);
  useEffect(() => {
    if (!hasDesign || designDefaulted.current) return;
    designDefaulted.current = true;
    if (new URLSearchParams(location.search).get("diseno")) return;
    // Same orientation as the design (without saving it as a preference).
    setPrefs((p) => ({ ...p, template: "libre", landscape: (layout?.design?.aspect ?? 1.5) >= 1 }));
  }, [hasDesign, layout?.design?.aspect]);

  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [seed, setSeed] = useState(0);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [fonts, setFonts] = useState<Fonts | null>(null);
  const [images, setImages] = useState<Images>(new Map());
  const [pages, setPages] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fromWall, setFromWall] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
      let next: Prefs = saved ? { ...DEFAULTS, ...saved } : DEFAULTS;
      // Opened from the wall's detail: print the design that was on screen there.
      const diseno = new URLSearchParams(location.search).get("diseno");
      if (diseno === "foco") next = { ...next, template: "recuadros", perSheet: 1 };
      else if (diseno === "diseno") next = { ...next, template: "libre" };
      else if (WALL_TEMPLATES.includes(diseno as Template)) next = { ...next, template: diseno as Template, landscape: true };
      setPrefs(next);
    } catch {
      /* private mode */
    }
    loadFonts().then(setFonts);
    setFromWall(new URLSearchParams(location.search).get("from") === "wall");
  }, []);
  const set = (p: Partial<Prefs>) =>
    setPrefs((prev) => {
      const next = { ...prev, ...p };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        /* private mode */
      }
      return next;
    });

  const srcs = [...ideas.map(ideaSrc), ...ideas.map(insetOf)];
  const srcKey = srcs.join("|");
  useEffect(() => {
    let off = false;
    loadImages(srcKey.split("|").filter(Boolean)).then((m) => !off && setImages(m));
    return () => {
      off = true;
    };
  }, [srcKey]);

  const paper = PAPERS.find((p) => p.id === prefs.paperId) ?? PAPERS[0];
  const photos: PrintPhoto[] = useMemo(
    () =>
      ideas
        .filter((i) => !excluded.has(i.idea_id))
        .map((i) => {
          const src = ideaSrc(i);
          const img = src ? images.get(src) : null;
          return {
            key: i.idea_id,
            src,
            ratio: img ? img.naturalWidth / img.naturalHeight : 4 / 3,
            title: i.title,
            affirmation: i.affirmation,
            area: i.area,
            inset: insetOf(i),
          };
        }),
    [ideas, excluded, images],
  );
  const sheets = useMemo(
    () => buildSheets(photos, { ...prefs, paper, seed, name: board?.display_name ?? "", design: layout?.design ?? null }),
    [photos, prefs, paper, seed, board?.display_name, layout?.design],
  );
  const W = prefs.landscape ? paper.h : paper.w;
  const H = prefs.landscape ? paper.w : paper.h;
  const ready = !!fonts && srcs.every((s) => !s || images.has(s));

  function full(): HTMLCanvasElement[] {
    return sheets.map((s) => renderSheet(s, images, fonts!));
  }

  async function print() {
    if (!ready) return;
    setError(null);
    setStatus("Preparando a 300 ppp…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      setPages(full().map((c) => c.toDataURL("image/jpeg", 0.93)));
      await new Promise((r) => setTimeout(r, 120));
      window.print();
    } catch {
      setError("Una imagen no se pudo preparar para imprimir. Prueba descargando los JPG.");
    } finally {
      setStatus(null);
    }
  }

  async function download() {
    if (!ready) return;
    setError(null);
    setStatus("Generando JPG…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      const slug = (board?.display_name ?? "tablero")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const canvases = full();
      for (let i = 0; i < canvases.length; i++) {
        const blob = await new Promise<Blob | null>((r) => canvases[i].toBlob(r, "image/jpeg", 0.93));
        if (!blob) throw new Error("toBlob");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `vision-2027-${slug}-${paper.id}${canvases.length > 1 ? `-${i + 1}` : ""}.jpg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        await new Promise((r) => setTimeout(r, 350));
      }
    } catch {
      setError("No se pudieron generar los JPG.");
    } finally {
      setStatus(null);
    }
  }

  function addPhoto() {
    if (!board || !head) return;
    const picking = pickImages(); // opens inside the click
    (async () => {
      const files = (await picking).slice(0, MAX_SNAPS - snapCount);
      if (!files.length) return;
      setError(null);
      const { failed, error } = await addSnaps(board.id, files, setStatus, applyVersion);
      if (failed) setError(failed === files.length ? (error ?? "No se pudo subir") : `${failed} no se pudieron subir: ${error}`);
      setStatus(null);
    })();
  }

  if (loading) return <p className="p-8 text-center text-ink-muted">Cargando tablero…</p>;
  if (notFound || !board) return <p className="p-8 text-center text-ink-muted">No encontramos ese tablero.</p>;

  return (
    <>
      {/* @page only applies when printing: exact paper, no margins (SELPHY prints borderless). */}
      <style>{`@page { size: ${W}mm ${H}mm; margin: 0; }`}</style>

      <div className="print:hidden">
        <SiteHeader active={isOwner ? "me" : null} />
        <div className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-3 md:px-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex gap-4 text-sm font-medium text-ink-muted">
                {fromWall && (
                  <Link href={`/wall?board=${board.id}`} className="hover:text-ink">
                    ← Volver al muro
                  </Link>
                )}
                <Link href={`/board/${board.id}${fromWall ? "?from=wall" : ""}`} className="hover:text-ink">
                  {fromWall ? "Ver tablero" : "← Volver al tablero"}
                </Link>
                <Link href={`/board/${board.id}/imprimir/frases`} className="font-semibold text-accent hover:text-ink">
                  ✂️ Frases recortadas
                </Link>
              </div>
              <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] md:text-[28px]">
                Imprimir · {board.display_name}
              </h1>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={download}
                disabled={!ready || !sheets.length || !!status}
                className="h-11 rounded-pill bg-chip px-4 text-sm font-semibold disabled:opacity-50"
              >
                ⬇ JPG 300 ppp
              </button>
              <button
                type="button"
                onClick={print}
                disabled={!ready || !sheets.length || !!status}
                className="h-11 rounded-pill bg-accent px-5 text-sm font-semibold text-accent-on disabled:opacity-50"
              >
                🖨 Imprimir {sheets.length > 1 ? `${sheets.length} hojas` : ""}
              </button>
            </div>
          </div>

          {(status || error) && (
            <p className={`mb-3 rounded-[12px] px-3 py-2 text-sm ${error ? "bg-accent-soft text-accent" : "bg-surface-soft"}`}>
              {error ?? status}
            </p>
          )}

          <div className="grid items-start gap-6 min-[860px]:grid-cols-[320px_minmax(0,1fr)]">
            {/* ===== Controls ===== */}
            <aside className="flex flex-col gap-5 rounded-panel bg-surface-soft p-4">
              <Group label="Papel">
                <div className="grid gap-1.5">
                  {PAPERS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => set({ paperId: p.id })}
                      className={`rounded-[12px] px-3 py-2 text-left ${p.id === paper.id ? "bg-ink text-bg" : "bg-bg hover:bg-chip"}`}
                    >
                      <span className="block text-sm font-semibold">{p.label}</span>
                      <span className={`block text-xs ${p.id === paper.id ? "opacity-75" : "text-ink-muted"}`}>{p.hint}</span>
                    </button>
                  ))}
                </div>
              </Group>

              <Group label="Diseño">
                <div className="flex flex-wrap gap-1.5">
                  {DESIGNS.map((d) => (
                    <Chip key={d.id} on={prefs.template === d.id} onClick={() => set({ template: d.id })}>
                      {d.label}
                    </Chip>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-ink-muted">{DESIGNS.find((d) => d.id === prefs.template)?.hint}</p>
                {prefs.template === "recuadros" ? null : prefs.template === "relleno" ? (
                  <button
                    type="button"
                    onClick={() => setSeed((s) => s + 1)}
                    className="mt-2 h-10 w-full rounded-[12px] bg-bg text-sm font-semibold hover:bg-chip"
                  >
                    ⟳ Reorganizar
                  </button>
                ) : null}
                {prefs.template === "recuadros" && (
                  <div className="mt-2 flex items-center gap-1.5">
                    <span className="mr-1 text-xs text-ink-muted">Por hoja</span>
                    {([1, 2, 4] as const).map((n) => (
                      <Chip key={n} on={prefs.perSheet === n} onClick={() => set({ perSheet: n })}>
                        {n}
                      </Chip>
                    ))}
                  </div>
                )}
              </Group>

              <Group label="Orientación">
                <div className="flex gap-1.5">
                  <Chip on={!prefs.landscape} onClick={() => set({ landscape: false })}>
                    ▯ Vertical
                  </Chip>
                  <Chip on={prefs.landscape} onClick={() => set({ landscape: true })}>
                    ▭ Horizontal
                  </Chip>
                </div>
              </Group>

              <Group label="Marco">
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(FRAMES) as FrameId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => set({ frame: id })}
                      aria-pressed={prefs.frame === id}
                      className={`flex h-9 items-center gap-2 rounded-pill bg-bg pl-1.5 pr-3 text-sm ${
                        prefs.frame === id ? "outline outline-2 outline-accent" : ""
                      }`}
                    >
                      <span className="h-6 w-6 rounded-full border border-line" style={{ background: FRAMES[id].bg }} />
                      {FRAMES[id].label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                  <Toggle on={prefs.phrases} onChange={(v) => set({ phrases: v })}>
                    Frases
                  </Toggle>
                  {ideas.some(insetOf) && (
                    <Toggle on={prefs.insets} onChange={(v) => set({ insets: v })}>
                      Fotos insertadas
                    </Toggle>
                  )}
                  {prefs.template !== "recuadros" && (
                    <Toggle on={prefs.header} onChange={(v) => set({ header: v })}>
                      Título
                    </Toggle>
                  )}
                </div>
              </Group>

              <Group label={`Fotos · ${photos.length} de ${ideas.length}`}>
                <div className="grid grid-cols-4 gap-1.5">
                  {ideas.map((i) => {
                    const off = excluded.has(i.idea_id);
                    const src = ideaSrc(i);
                    return (
                      <button
                        key={i.idea_id}
                        type="button"
                        title={off ? `Incluir ${i.title || "tu foto"}` : `Quitar ${i.title || "tu foto"} de la impresión`}
                        onClick={() =>
                          setExcluded((prev) => {
                            const next = new Set(prev);
                            if (next.has(i.idea_id)) next.delete(i.idea_id);
                            else if (photos.length > 1) next.add(i.idea_id);
                            return next;
                          })
                        }
                        className={`relative aspect-square overflow-hidden rounded-[8px] bg-chip transition-opacity ${
                          off ? "opacity-35" : "outline outline-2 outline-offset-1 outline-accent"
                        }`}
                      >
                        {src && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={sized(src, 160)} alt={i.title} className="h-full w-full object-cover" />
                        )}
                        {(i.snap || i.image?.uploaded) && (
                          <span className="absolute bottom-0.5 left-0.5 rounded bg-black/55 px-1 text-[9px] font-semibold text-white">
                            tuya
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {isOwner && snapCount < MAX_SNAPS && (
                  <button
                    type="button"
                    onClick={addPhoto}
                    disabled={!!status}
                    className="mt-2 h-10 w-full rounded-[12px] border-2 border-dashed border-line text-sm font-semibold text-ink-muted hover:border-accent hover:text-accent disabled:opacity-50"
                  >
                    📷 Agregar fotos mías
                  </button>
                )}
              </Group>
            </aside>

            {/* ===== Preview ===== */}
            <section className="min-w-0">
              <Previews sheets={sheets} images={images} fonts={fonts} />
              <div className="mt-4 rounded-[14px] bg-surface-soft p-4 text-sm leading-relaxed text-ink-muted">
                <p className="font-semibold text-ink">Cómo imprimir en tu Canon</p>
                <ul className="mt-1 list-disc pl-5">
                  <li>
                    <b>Desde aquí:</b> «Imprimir» abre el diálogo del navegador con la hoja a {paper.label}. Elige tu
                    SELPHY/PIXMA, ese mismo tamaño de papel, escala 100 % y «sin bordes».
                  </li>
                  <li>
                    <b>Con la app:</b> descarga los JPG (300 ppp, {Math.round((W / 25.4) * 300)}×
                    {Math.round((H / 25.4) * 300)} px) y ábrelos en SELPHY Photo Layout o Canon PRINT, o cópialos a
                    una tarjeta SD.
                  </li>
                </ul>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Print-only: one full-bleed image per sheet. */}
      <div className="hidden print:block">
        {pages.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={src}
            alt=""
            style={{
              display: "block",
              width: `${W}mm`,
              height: `${H - 0.3}mm`,
              objectFit: "cover",
              breakAfter: i < pages.length - 1 ? "page" : "auto",
            }}
          />
        ))}
      </div>
    </>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-[.08em] text-ink-muted">{label}</p>
      {children}
    </div>
  );
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
      {children}
    </label>
  );
}

/** Sheets drawn at screen resolution with the same renderer as the print. */
function Previews({ sheets, images, fonts }: { sheets: Sheet[]; images: Images; fonts: Fonts | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCw(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const many = sheets.length > 1;
  const maxH = typeof window === "undefined" ? 700 : window.innerHeight * (many ? 0.5 : 0.74);
  return (
    <div ref={box} className={`flex flex-wrap justify-center gap-5 rounded-panel bg-[#E9E2DA] p-5 ${many ? "" : "min-h-[50vh] items-center"}`}>
      {!sheets.length && <p className="text-sm text-ink-muted">Este tablero aún no tiene imágenes.</p>}
      {cw > 0 &&
        fonts &&
        sheets.map((s, i) => {
          const avail = many ? Math.min((cw - 40 - 20) / 2, 420) : cw - 40;
          const w = Math.floor(Math.min(avail, (maxH * s.w) / s.h));
          return <SheetCanvas key={i} sheet={s} images={images} fonts={fonts} width={w} label={many ? `Hoja ${i + 1}` : undefined} />;
        })}
    </div>
  );
}

function SheetCanvas({ sheet, images, fonts, width, label }: { sheet: Sheet; images: Images; fonts: Fonts; width: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.round((width * sheet.h) / sheet.w);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawSheet(ctx, sheet, (width * dpr) / sheet.w, images, fonts);
  }, [sheet, images, fonts, width, height]);
  return (
    <figure className="flex flex-col items-center gap-1.5">
      <canvas ref={ref} style={{ width, height }} className="shadow-[0_10px_30px_rgba(60,35,15,.28)]" />
      {label && <figcaption className="text-xs text-ink-muted">{label}</figcaption>}
    </figure>
  );
}
