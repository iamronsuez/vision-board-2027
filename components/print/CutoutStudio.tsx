"use client";
// "Frases recortadas": the big 2027 and the owner's phrases as magazine cut-out letters, to
// print (A4 on a PIXMA, or SELPHY paper), cut out and paste on a physical board.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { Chip } from "@/components/nova/NovaChat";
import { ideasOf, useBoard } from "@/components/board/use-board";
import { PAPERS } from "@/lib/print/layout";
import {
  buildCutouts,
  drawCutoutSheet,
  loadCutoutFonts,
  renderCutoutSheet,
  type CutoutFit,
  type CutoutMode,
  type CutoutPalette,
  type CutoutSize,
  type CutoutStyleChoice,
  type Fonts,
} from "@/lib/print/cutouts";

const MODES: { id: CutoutMode; label: string; hint: string }[] = [
  { id: "letras", label: "Letra por letra", hint: "Cada letra en su retazo, como nota de revista" },
  { id: "palabras", label: "Palabras", hint: "Cada palabra recortada entera: más fácil de recortar" },
  { id: "mixto", label: "Mezcla", hint: "Algunas palabras enteras y otras letra por letra" },
];
const SIZES: { id: CutoutSize; label: string }[] = [
  { id: "s", label: "Chicas" },
  { id: "m", label: "Medianas" },
  { id: "l", label: "Grandes" },
];
const PALETTES: { id: CutoutPalette; label: string }[] = [
  { id: "color", label: "Revista a color" },
  { id: "bn", label: "Blanco y negro" },
  { id: "pastel", label: "Pastel" },
];

const STYLE_OPTIONS: { id: CutoutStyleChoice; label: string; hint: string }[] = [
  { id: "revista", label: "📰 Revista", hint: "Retazos de revista, cada uno con su letra, color y corte" },
  { id: "diario", label: "🗞 Diario", hint: "Titulares de diario en papel de periódico, con texto de fondo" },
  { id: "etiqueta", label: "🏷 Etiquetadora", hint: "Cinta de etiquetadora con letras en relieve, una por palabra" },
  { id: "washi", label: "🎀 Cinta washi", hint: "Palabras escritas con plumón sobre cinta adhesiva decorada" },
  { id: "sticker", label: "⭐ Stickers", hint: "Letras gordas tipo sticker con borde blanco para recortar" },
  { id: "sello", label: "🔖 Sello", hint: "Palabras estampadas con timbre de goma, con su marco" },
  { id: "ficha", label: "🟫 Fichas de madera", hint: "Cada letra en una ficha cuadrada de madera" },
  { id: "mano", label: "✍️ Escrito a mano", hint: "Palabras a mano en fichas rayadas, kraft o post-its" },
  { id: "mezcla", label: "🎲 Mezcla de estilos", hint: "Cada frase en un estilo distinto" },
];

const FITS: { id: CutoutFit; label: string; hint: string }[] = [
  { id: "aireado", label: "Aireado", hint: "Cada frase centrada en su bloque, con aire entre ellas" },
  { id: "compacto", label: "Compacto", hint: "Las frases se juntan una tras otra y las letras se cortan entre líneas; si achicarlas un poco ahorra una hoja, lo hace" },
  { id: "una", label: "Todo en 1 hoja", hint: "Compacto y ajusta el tamaño de las letras para que todo quepa en una hoja" },
];

type Prefs = {
  style: CutoutStyleChoice;
  fit: CutoutFit;
  paperId: string;
  landscape: boolean;
  mode: CutoutMode;
  size: CutoutSize;
  palette: CutoutPalette;
  big2027: boolean;
};
const DEFAULTS: Prefs = { style: "revista", fit: "compacto", paperId: "a4", landscape: false, mode: "letras", size: "m", palette: "color", big2027: true };
const PREFS_KEY = "vb-cutouts-1";
const EXAMPLES = "Este es mi año\nConfío en mí\nSantiago 2027";

export function CutoutStudio({ boardId }: { boardId: string }) {
  const { board, head, isOwner, loading, notFound } = useBoard(boardId);
  const ideas = ideasOf(head);
  const scope = useRef<HTMLDivElement>(null);

  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [own, setOwn] = useState(EXAMPLES);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [seed, setSeed] = useState(1);
  const [fonts, setFonts] = useState<Fonts | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const textKey = `vb-cutouts-text-${boardId}`;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null");
      if (saved) setPrefs({ ...DEFAULTS, ...saved });
      const t = localStorage.getItem(textKey);
      if (t !== null) setOwn(t);
    } catch {
      /* private mode */
    }
    if (scope.current) loadCutoutFonts(scope.current).then(setFonts);
  }, [textKey]);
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
  const setText = (t: string) => {
    setOwn(t);
    try {
      localStorage.setItem(textKey, t);
    } catch {
      /* private mode */
    }
  };

  const paper = PAPERS.find((p) => p.id === prefs.paperId) ?? PAPERS[PAPERS.length - 1];
  const W = prefs.landscape ? paper.h : paper.w;
  const H = prefs.landscape ? paper.w : paper.h;
  const phrases = useMemo(
    () => [
      ...ideas.filter((i) => !skip.has(i.idea_id) && i.affirmation).map((i) => i.affirmation),
      ...own.split("\n").map((l) => l.trim()).filter(Boolean),
    ],
    [ideas, skip, own],
  );
  const sheets = useMemo(
    () =>
      fonts
        ? buildCutouts(
            { W, H, mode: prefs.mode, size: prefs.size, palette: prefs.palette, big2027: prefs.big2027, phrases, seed, fit: prefs.fit, style: prefs.style },
            fonts,
          )
        : [],
    [fonts, W, H, prefs, phrases, seed],
  );
  // How many sheets the airy layout would take, to show what compacting saves.
  const airy = useMemo(
    () =>
      fonts && prefs.fit !== "aireado"
        ? buildCutouts(
            { W, H, mode: prefs.mode, size: prefs.size, palette: prefs.palette, big2027: prefs.big2027, phrases, seed, fit: "aireado", style: prefs.style },
            fonts,
          ).length
        : sheets.length,
    [fonts, W, H, prefs, phrases, seed, sheets.length],
  );

  async function print() {
    if (!fonts || !sheets.length) return;
    setStatus("Preparando a 300 ppp…");
    await new Promise((r) => setTimeout(r, 30));
    setPages(sheets.map((s) => renderCutoutSheet(s, fonts).toDataURL("image/jpeg", 0.93)));
    await new Promise((r) => setTimeout(r, 120));
    setStatus(null);
    window.print();
  }

  async function download() {
    if (!fonts || !sheets.length) return;
    setStatus("Generando JPG…");
    await new Promise((r) => setTimeout(r, 30));
    for (let i = 0; i < sheets.length; i++) {
      const blob = await new Promise<Blob | null>((r) => renderCutoutSheet(sheets[i], fonts).toBlob(r, "image/jpeg", 0.93));
      if (!blob) continue;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `frases-2027-${paper.id}${sheets.length > 1 ? `-${i + 1}` : ""}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      await new Promise((r) => setTimeout(r, 350));
    }
    setStatus(null);
  }

  return (
    <div ref={scope}>
      <style>{`@page { size: ${W}mm ${H}mm; margin: 0; }`}</style>
      <div className="print:hidden">
        <SiteHeader active={isOwner ? "me" : null} />
        {loading ? (
          <p className="p-8 text-center text-ink-muted">Cargando…</p>
        ) : notFound || !board ? (
          <p className="p-8 text-center text-ink-muted">No encontramos ese tablero.</p>
        ) : (
          <div className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-3 md:px-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="flex gap-4 text-sm font-medium text-ink-muted">
                  <Link href={`/board/${board.id}`} className="hover:text-ink">
                    ← Volver al tablero
                  </Link>
                  <Link href={`/board/${board.id}/imprimir`} className="hover:text-ink">
                    🖨 Imprimir el collage
                  </Link>
                </div>
                <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] md:text-[28px]">
                  ✂️ Frases recortadas · {board.display_name}
                </h1>
                <p className="text-sm text-ink-muted">Letras para recortar y pegar en tu tablero de papel: revista, diario, etiquetas, stickers, sellos y más.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={download}
                  disabled={!sheets.length || !!status}
                  className="h-11 rounded-pill bg-chip px-4 text-sm font-semibold disabled:opacity-50"
                >
                  ⬇ JPG 300 ppp
                </button>
                <button
                  type="button"
                  onClick={print}
                  disabled={!sheets.length || !!status}
                  className="h-11 rounded-pill bg-accent px-5 text-sm font-semibold text-accent-on disabled:opacity-50"
                >
                  🖨 Imprimir {sheets.length > 1 ? `${sheets.length} hojas` : ""}
                </button>
              </div>
            </div>

            <div className="grid items-start gap-6 min-[900px]:grid-cols-[320px_minmax(0,1fr)]">
              <aside className="flex flex-col gap-5 rounded-panel bg-surface-soft p-4">
                <Group label="Texto">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={prefs.big2027} onChange={(e) => set({ big2027: e.target.checked })} />
                    «2027» gigante
                  </label>
                  {ideas.length > 0 && (
                    <>
                      <p className="mb-1 mt-3 text-xs text-ink-muted">Frases de tu tablero</p>
                      <div className="flex flex-col gap-1">
                        {ideas.map((i) => (
                          <label key={i.idea_id} className="flex items-start gap-2 text-sm leading-5">
                            <input
                              type="checkbox"
                              className="mt-0.5"
                              checked={!skip.has(i.idea_id)}
                              onChange={() =>
                                setSkip((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(i.idea_id)) next.delete(i.idea_id);
                                  else next.add(i.idea_id);
                                  return next;
                                })
                              }
                            />
                            {i.affirmation}
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                  <p className="mb-1 mt-3 text-xs text-ink-muted">Tus frases (una por línea)</p>
                  <textarea
                    value={own}
                    onChange={(e) => setText(e.target.value)}
                    rows={5}
                    maxLength={1200}
                    placeholder={EXAMPLES}
                    className="w-full rounded-[12px] border border-line bg-bg px-3 py-2 text-[15px] outline-none focus:border-accent"
                  />
                </Group>

                <Group label="Ajuste · ahorrar hojas">
                  <div className="flex flex-wrap gap-1.5">
                    {FITS.map((f) => (
                      <Chip key={f.id} on={prefs.fit === f.id} onClick={() => set({ fit: f.id })}>
                        {f.label}
                      </Chip>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">{FITS.find((f) => f.id === prefs.fit)?.hint}</p>
                  {fonts && sheets.length > 0 && (
                    <p className="mt-1.5 text-sm font-semibold">
                      {sheets.length} {sheets.length === 1 ? "hoja" : "hojas"}
                      {airy > sheets.length && (
                        <span className="font-normal text-[#2F7D4F]">
                          {" "}
                          · ahorras {airy - sheets.length} de {airy}
                        </span>
                      )}
                    </p>
                  )}
                </Group>

                <Group label="Estilo">
                  <div className="flex flex-wrap gap-1.5">
                    {STYLE_OPTIONS.map((o) => (
                      <Chip key={o.id} on={prefs.style === o.id} onClick={() => set({ style: o.id })}>
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">{STYLE_OPTIONS.find((o) => o.id === prefs.style)?.hint}</p>
                </Group>

                {(prefs.style === "revista" || prefs.style === "diario" || prefs.style === "mezcla") && (
                <Group label="Recorte">
                  <div className="flex flex-wrap gap-1.5">
                    {MODES.map((m) => (
                      <Chip key={m.id} on={prefs.mode === m.id} onClick={() => set({ mode: m.id })}>
                        {m.label}
                      </Chip>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">{MODES.find((m) => m.id === prefs.mode)?.hint}</p>
                </Group>
                )}

                <Group label="Letras">
                  <div className="flex flex-wrap gap-1.5">
                    {SIZES.map((s) => (
                      <Chip key={s.id} on={prefs.size === s.id} onClick={() => set({ size: s.id })}>
                        {s.label}
                      </Chip>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {PALETTES.map((p) => (
                      <Chip key={p.id} on={prefs.palette === p.id} onClick={() => set({ palette: p.id })}>
                        {p.label}
                      </Chip>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSeed((s) => s + 1)}
                    className="mt-3 h-10 w-full rounded-pill bg-ink text-sm font-semibold text-bg"
                  >
                    🎲 Otra mezcla de recortes
                  </button>
                </Group>

                <Group label="Papel">
                  <div className="flex flex-wrap gap-1.5">
                    {PAPERS.map((p) => (
                      <Chip key={p.id} on={paper.id === p.id} onClick={() => set({ paperId: p.id })}>
                        {p.label}
                      </Chip>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-1.5">
                    <Chip on={!prefs.landscape} onClick={() => set({ landscape: false })}>
                      Vertical
                    </Chip>
                    <Chip on={prefs.landscape} onClick={() => set({ landscape: true })}>
                      Horizontal
                    </Chip>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-muted">{paper.hint}</p>
                </Group>
              </aside>

              <section className="flex flex-col gap-4">
                {!fonts ? (
                  <p className="p-8 text-center text-ink-muted">Cargando tipografías…</p>
                ) : sheets.length === 0 ? (
                  <p className="rounded-panel bg-surface-soft p-8 text-center text-ink-muted">Escribe una frase o activa el 2027.</p>
                ) : (
                  sheets.map((s, i) => <Preview key={i} sheet={s} fonts={fonts} n={i + 1} total={sheets.length} />)
                )}
                {status && <p className="text-sm text-ink-muted">{status}</p>}
                <p className="text-xs leading-5 text-ink-muted">
                  Imprime al 100 % («tamaño real», sin ajustar a la página). Los retazos blancos llevan un borde gris suave para
                  guiar la tijera.
                </p>
              </section>
            </div>
          </div>
        )}
      </div>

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
    </div>
  );
}

function Preview({ sheet, fonts, n, total }: { sheet: ReturnType<typeof buildCutouts>[number]; fonts: Fonts; n: number; total: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const cssW = c.parentElement?.clientWidth ?? 600;
    const w = Math.min(cssW, sheet.w > sheet.h ? 820 : 560);
    const dpr = window.devicePixelRatio || 1;
    const k = (w / sheet.w) * dpr;
    c.width = Math.round(sheet.w * k);
    c.height = Math.round(sheet.h * k);
    c.style.width = `${w}px`;
    c.style.height = `${(w * sheet.h) / sheet.w}px`;
    drawCutoutSheet(c.getContext("2d")!, sheet, k, fonts);
  }, [sheet, fonts]);
  return (
    <figure className="flex flex-col items-center gap-1.5 rounded-panel bg-surface-soft p-4">
      <canvas ref={ref} className="shadow-[0_6px_24px_rgba(0,0,0,.14)]" />
      {total > 1 && (
        <figcaption className="text-xs text-ink-muted">
          Hoja {n} de {total}
        </figcaption>
      )}
    </figure>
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
