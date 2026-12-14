import { galeria, mosaico, polaroids, libre } from "./wall-designs";
import type { Design } from "@/lib/board";

// Print studio layouts, all in millimetres. Pure functions: a Sheet is a list of drawing
// items that lib/print/render.ts paints onto a canvas (preview, 300 ppp JPG and print).

export type Paper = { id: string; label: string; hint: string; w: number; h: number };

/** Canon photo papers (portrait mm). SELPHY prints borderless, so the sheet IS the photo. */
export const PAPERS: Paper[] = [
  { id: "postal", label: "Postal 10×15", hint: "SELPHY CP1300 / CP1500 · papel postal (KP-108IN)", w: 100, h: 148 },
  { id: "l", label: "Tamaño L 9×13", hint: "SELPHY · papel L (KL-36IP)", w: 89, h: 119 },
  { id: "tarjeta", label: "Tarjeta 5,4×8,6", hint: "SELPHY · papel tarjeta / stickers (KC-36IP)", w: 54, h: 86 },
  { id: "cuadrada", label: "Cuadrada 6,8×6,8", hint: "SELPHY Square QX10", w: 68, h: 68 },
  { id: "13x18", label: "13×18", hint: "PIXMA / inyección de tinta", w: 127, h: 178 },
  { id: "a4", label: "A4", hint: "PIXMA, hoja completa", w: 210, h: 297 },
];

export type FrameId = "blanco" | "crema" | "negro" | "coral";
export const FRAMES: Record<FrameId, { label: string; bg: string; ink: string; tag: string; cut: string }> = {
  blanco: { label: "Blanco", bg: "#FFFFFF", ink: "#2A1E16", tag: "#B9543C", cut: "#C8BDB3" },
  crema: { label: "Crema", bg: "#F6EEE3", ink: "#2A1E16", tag: "#B9543C", cut: "#C2B3A3" },
  negro: { label: "Negro", bg: "#1E1A17", ink: "#F7F1EA", tag: "#F0A58F", cut: "#5A504A" },
  coral: { label: "Coral", bg: "#E2765C", ink: "#FFFFFF", tag: "#FFF1EA", cut: "#F3B6A6" },
};

/** galeria/collage/mosaico = the wall's detail designs; relleno = fills the sheet edge to edge. */
export type Template = "libre" | "galeria" | "collage" | "mosaico" | "relleno" | "recuadros";
export const WALL_TEMPLATES: Template[] = ["galeria", "collage", "mosaico"];

export type PrintPhoto = {
  key: string;
  src: string | null;
  ratio: number; // width / height of the source image
  title: string;
  affirmation: string;
  area: string;
  /** Photo set into the generated image (the board card's corner photo), if any. */
  inset: string | null;
};

export type PrintOptions = {
  paper: Paper;
  landscape: boolean;
  template: Template;
  perSheet: 1 | 2 | 4;
  frame: FrameId;
  phrases: boolean;
  header: boolean; // collage: "Mi 2027 · Nombre" band
  insets: boolean; // print each idea's photo inside its generated image
  seed: number; // collage arrangement; 0 = board order
  name: string;
  /** The board's free collage (libre); null = automatic arrangement. */
  design?: Design | null;
};

type Box = { x: number; y: number; w: number; h: number };
export type Item =
  | ({ kind: "rect"; fill: string; shadow?: boolean } & Box)
  | ({ kind: "cork"; fill: string } & Box)
  | { kind: "tag"; text: string; x: number; y: number; h: number; color: string }
  | { kind: "group"; cx: number; cy: number; angle: number; items: Item[] }
  | ({ kind: "photo"; src: string | null; key: string; fill: string } & Box)
  | ({ kind: "shade" } & Box)
  | ({ kind: "inset"; src: string; angle: number } & Box)
  | ({
      kind: "text";
      text: string;
      font: "hand" | "sans";
      size: number; // mm, the largest allowed; shrinks to fit
      color: string;
      align: "left" | "center" | "right";
      valign: "top" | "middle" | "bottom";
      maxLines: number;
      bold?: boolean;
      upper?: boolean;
    } & Box)
  | { kind: "cut"; x1: number; y1: number; x2: number; y2: number; color: string };

export type Sheet = { w: number; h: number; items: Item[] };

const PLACEHOLDER = ["#E2765C", "#D9C2AA", "#C9A27E", "#EFEAE5", "#F1ECE7"];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function buildSheets(photos: PrintPhoto[], o: PrintOptions): Sheet[] {
  if (!photos.length) return [];
  const W = o.landscape ? o.paper.h : o.paper.w;
  const H = o.landscape ? o.paper.w : o.paper.h;
  switch (o.template) {
    case "libre":
      return [libre(photos, o, W, H)];
    case "galeria":
      return [galeria(photos, o, W, H)];
    case "collage":
      return [polaroids(photos, o, W, H)];
    case "mosaico":
      return [mosaico(photos, o, W, H)];
    case "relleno":
      return [collage(photos, o, W, H)];
    default:
      return frames(photos, o, W, H);
  }
}

/** The idea's own photo, framed and tilted in the top-left corner of its image (as on the board). */
function inset(items: Item[], p: PrintPhoto, o: PrintOptions, box: Box) {
  if (!o.insets || !p.inset || Math.min(box.w, box.h) < 22) return;
  const size = clamp(Math.min(box.w, box.h) * 0.34, 9, 46);
  const off = size * 0.1;
  items.push({ kind: "inset", src: p.inset, angle: -4, x: box.x + off, y: box.y + off, w: size, h: size });
}

/* ── Collage: every photo on one sheet, rows/columns that fill it edge to edge ────── */

function collage(photos: PrintPhoto[], o: PrintOptions, W: number, H: number): Sheet {
  const f = FRAMES[o.frame];
  const short = Math.min(W, H);
  const gap = clamp(short * 0.022, 1.2, 4);
  const band = o.header ? clamp(H * 0.1, 8, 26) : 0;
  const area = { x: gap, y: gap, w: W - 2 * gap, h: H - 2 * gap - band };
  const cells = fillRect(
    photos.map((p) => p.ratio),
    area,
    gap,
    o.seed,
  );

  const items: Item[] = [{ kind: "rect", x: 0, y: 0, w: W, h: H, fill: f.bg }];
  cells.forEach((c) => {
    const p = photos[c.i];
    items.push({ kind: "photo", ...c, src: p.src, key: p.key, fill: PLACEHOLDER[c.i % PLACEHOLDER.length] });
    inset(items, p, o, c);
    if (o.phrases && c.w >= 22 && c.h >= 16 && p.affirmation) {
      const size = clamp(Math.min(c.w, c.h) * 0.09, 2.6, 8);
      const pad = size * 0.7;
      const textH = size * 2.4;
      items.push({ kind: "shade", x: c.x, y: c.y + c.h - textH - pad * 2, w: c.w, h: textH + pad * 2 });
      items.push({
        kind: "text",
        text: p.affirmation,
        font: "hand",
        size,
        color: "#FFFFFF",
        align: "left",
        valign: "bottom",
        maxLines: 2,
        x: c.x + pad,
        y: c.y + c.h - textH - pad,
        w: c.w - pad * 2,
        h: textH,
      });
    }
  });

  if (band) {
    const y = H - gap - band;
    items.push({
      kind: "text",
      text: "Mi 2027",
      font: "hand",
      size: band * 0.62,
      color: f.ink,
      align: "left",
      valign: "middle",
      maxLines: 1,
      bold: true,
      x: gap + 1,
      y,
      w: W * 0.5,
      h: band,
    });
    items.push({
      kind: "text",
      text: o.name ? `${o.name} · Vision Board` : "Vision Board",
      font: "sans",
      size: clamp(band * 0.22, 2, 4.2),
      color: f.tag,
      align: "right",
      valign: "middle",
      maxLines: 1,
      bold: true,
      upper: true,
      x: W * 0.45,
      y,
      w: W * 0.55 - gap - 1,
      h: band,
    });
  }
  return { w: W, h: H, items };
}

type Cell = Box & { i: number };

/**
 * Splits `rect` into one cell per photo, filling it exactly. Tries every way to cut the
 * order into rows (and into columns), and for seed > 0 a dozen shuffled orders; keeps the
 * split whose cells deviate least from the photos' own shapes (= least cropping).
 */
export function fillRect(ratios: number[], rect: Box, gap: number, seed: number): Cell[] {
  const n = ratios.length;
  const idx = ratios.map((_, i) => i);
  const orders = seed === 0 ? [idx] : Array.from({ length: 12 }, (_, k) => shuffle(idx, seed * 7919 + k * 104729));
  const short = Math.min(rect.w, rect.h);
  let best: { cost: number; cells: Cell[] } | null = null;

  for (const order of orders) {
    for (const dir of ["rows", "cols"] as const) {
      // In "cols" mode we lay out the transposed problem and flip it back.
      const along = dir === "rows" ? rect.w : rect.h;
      const across = dir === "rows" ? rect.h : rect.w;
      const r = (i: number) => (dir === "rows" ? ratios[i] : 1 / ratios[i]);
      for (let m = 0; m < 1 << (n - 1); m++) {
        const groups: number[][] = [[order[0]]];
        for (let k = 1; k < n; k++) {
          if (m & (1 << (k - 1))) groups.push([order[k]]);
          else groups[groups.length - 1].push(order[k]);
        }
        const thick = groups.map((g) => (along - (g.length - 1) * gap) / g.reduce((s, i) => s + r(i), 0));
        const total = thick.reduce((a, b) => a + b, 0);
        const s = (across - (groups.length - 1) * gap) / total; // stretch across → crop
        if (s <= 0) continue;
        const sizes = groups.map((g) => g.length);
        let cost = Math.abs(Math.log(s)) + 0.05 * (Math.max(...sizes) - Math.min(...sizes));
        const cells: Cell[] = [];
        let off = 0;
        groups.forEach((g, gi) => {
          const t = thick[gi] * s;
          let pos = 0;
          for (const i of g) {
            const len = r(i) * thick[gi];
            if (Math.min(len, t) < short * 0.16) cost += 0.4; // sliver
            cells.push(
              dir === "rows"
                ? { i, x: rect.x + pos, y: rect.y + off, w: len, h: t }
                : { i, x: rect.x + off, y: rect.y + pos, w: t, h: len },
            );
            pos += len + gap;
          }
          off += t + gap;
        });
        if (!best || cost < best.cost - 1e-9) best = { cost, cells };
      }
    }
  }
  return best!.cells;
}

function shuffle<T>(a: T[], seed: number): T[] {
  const out = [...a];
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ── Recuadros: polaroid-style frames, 1, 2 or 4 per sheet with cut lines ─────────── */

function frames(photos: PrintPhoto[], o: PrintOptions, W: number, H: number): Sheet[] {
  const f = FRAMES[o.frame];
  const cols = o.perSheet === 4 ? 2 : o.perSheet === 2 && W > H ? 2 : 1;
  const rows = o.perSheet / cols;
  const cw = W / cols;
  const ch = H / rows;
  const sheets: Sheet[] = [];

  for (let start = 0; start < photos.length; start += o.perSheet) {
    const items: Item[] = [{ kind: "rect", x: 0, y: 0, w: W, h: H, fill: f.bg }];
    photos.slice(start, start + o.perSheet).forEach((p, k) => {
      const x = (k % cols) * cw;
      const y = Math.floor(k / cols) * ch;
      // Inside each frame: an even border, a deeper lip at the bottom for the phrase.
      const pad = o.perSheet > 1 ? clamp(Math.min(cw, ch) * 0.025, 1, 3) : 0;
      const fx = x + pad;
      const fy = y + pad;
      const fw = cw - pad * 2;
      const fh = ch - pad * 2;
      const m = clamp(Math.min(fw, fh) * 0.06, 2.2, 9);
      const lip = o.phrases ? clamp(fh * 0.2, 9, 46) : m;
      const photo = { x: fx + m, y: fy + m, w: fw - m * 2, h: fh - m - lip };
      items.push({ kind: "photo", ...photo, src: p.src, key: p.key, fill: PLACEHOLDER[(start + k) % PLACEHOLDER.length] });
      inset(items, p, o, photo);
      if (o.phrases) {
        const tagSize = clamp(lip * 0.12, 1.6, 4);
        items.push({
          kind: "text",
          text: p.affirmation || p.title,
          font: "hand",
          size: clamp(lip * 0.3, 3, 14),
          color: f.ink,
          align: "center",
          valign: "middle",
          maxLines: 2,
          x: photo.x,
          y: photo.y + photo.h + lip * 0.06,
          w: photo.w,
          h: lip * 0.68,
        });
        items.push({
          kind: "text",
          text: p.area,
          font: "sans",
          size: tagSize,
          color: f.tag,
          align: "center",
          valign: "top",
          maxLines: 1,
          bold: true,
          upper: true,
          x: photo.x,
          y: photo.y + photo.h + lip * 0.74,
          w: photo.w,
          h: tagSize * 1.6,
        });
      }
    });
    // Dashed cut guides between frames.
    for (let c = 1; c < cols; c++) items.push({ kind: "cut", x1: c * cw, y1: 0, x2: c * cw, y2: H, color: f.cut });
    for (let r = 1; r < rows; r++) items.push({ kind: "cut", x1: 0, y1: r * ch, x2: W, y2: r * ch, color: f.cut });
    sheets.push({ w: W, h: H, items });
  }
  return sheets;
}
