"use client";
// Paints a print Sheet (mm) onto a canvas. The same code draws the on-screen preview, the
// 300 ppp JPG and the pages sent to the printer, so what you see is what prints.
import { optimizable } from "@/components/ui/v-image";
import type { Item, Sheet } from "./layout";

export const PRINT_DPI = 300;
export const pxPerMm = (dpi: number) => dpi / 25.4;

export type Fonts = { hand: string; sans: string };
export type Images = Map<string, HTMLImageElement | null>;

/** next/font family names (hashed) from the CSS variables, loaded before drawing. */
export async function loadFonts(): Promise<Fonts> {
  const css = getComputedStyle(document.body);
  const hand = css.getPropertyValue("--font-caveat").trim() || "cursive";
  const sans = css.getPropertyValue("--font-inter").trim() || "sans-serif";
  await Promise.all([
    document.fonts.load(`700 40px ${hand}`, "Mi 2027 áé"),
    document.fonts.load(`600 20px ${sans}`, "VISION"),
  ]).catch(() => undefined);
  return { hand, sans };
}

/** Same-origin URL (through Vercel's optimizer) so the canvas stays exportable. */
export function printSrc(src: string): string {
  return optimizable(src) ? `/_next/image?url=${encodeURIComponent(src)}&w=1920&q=90` : src;
}

const cache = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = printSrc(src);
    });
    cache.set(src, p);
  }
  return p;
}

export async function loadImages(srcs: (string | null)[]): Promise<Images> {
  const uniq = [...new Set(srcs.filter((s): s is string => !!s))];
  const out: Images = new Map();
  await Promise.all(uniq.map(async (s) => out.set(s, await loadImage(s))));
  return out;
}

export function drawSheet(ctx: CanvasRenderingContext2D, sheet: Sheet, k: number, images: Images, fonts: Fonts) {
  ctx.save();
  ctx.scale(k, k); // everything below is in mm
  for (const it of sheet.items) drawItem(ctx, it, images, fonts, k);
  ctx.restore();
}

function drawItem(ctx: CanvasRenderingContext2D, it: Item, images: Images, fonts: Fonts, k: number) {
  switch (it.kind) {
    case "rect":
      ctx.save();
      if (it.shadow) {
        // Shadow blur/offset are in device pixels, not affected by the mm transform.
        ctx.shadowColor = "rgba(60,35,15,.32)";
        ctx.shadowBlur = 2.4 * k;
        ctx.shadowOffsetY = 1 * k;
      }
      ctx.fillStyle = it.fill;
      ctx.fillRect(it.x, it.y, it.w, it.h);
      ctx.restore();
      return;
    case "cork": {
      // Same cork as the wall's detail: warm radial gradient + fine dot grain.
      const g = ctx.createRadialGradient(
        it.x + it.w / 2, it.y + it.h * 0.4, 0,
        it.x + it.w / 2, it.y + it.h * 0.4, Math.max(it.w, it.h) * 0.75,
      );
      g.addColorStop(0, "#D8B995");
      g.addColorStop(0.7, "#C9A27E");
      g.addColorStop(1, "#BD946C");
      ctx.fillStyle = g;
      ctx.fillRect(it.x, it.y, it.w, it.h);
      ctx.fillStyle = "rgba(0,0,0,.08)";
      const step = 0.9;
      for (let y = it.y + step / 2; y < it.y + it.h; y += step)
        for (let x = it.x + step / 2; x < it.x + it.w; x += step) ctx.fillRect(x, y, 0.16, 0.16);
      return;
    }
    case "group":
      ctx.save();
      ctx.translate(it.cx, it.cy);
      ctx.rotate((it.angle * Math.PI) / 180);
      for (const child of it.items) drawItem(ctx, child, images, fonts, k);
      ctx.restore();
      return;
    case "tag": {
      ctx.save();
      ctx.scale(1 / k, 1 / k);
      const h = it.h * k;
      const size = h * 0.5;
      ctx.font = `600 ${size}px ${fonts.sans}`;
      ctx.letterSpacing = `${size * 0.08}px`;
      const text = it.text.toUpperCase();
      const w = ctx.measureText(text).width + h * 0.9;
      ctx.fillStyle = "rgba(255,255,255,.92)";
      ctx.beginPath();
      ctx.roundRect(it.x * k, it.y * k, w, h, h / 2);
      ctx.fill();
      ctx.fillStyle = it.color;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(text, it.x * k + h * 0.45, it.y * k + h * 0.54);
      ctx.letterSpacing = "0px";
      ctx.restore();
      return;
    }
    case "photo": {
      ctx.fillStyle = it.fill;
      ctx.fillRect(it.x, it.y, it.w, it.h);
      const img = it.src ? images.get(it.src) : null;
      if (img) drawCover(ctx, img, it.x, it.y, it.w, it.h);
      return;
    }
    case "inset": {
      const img = images.get(it.src);
      if (!img) return;
      ctx.save();
      ctx.translate(it.x + it.w / 2, it.y + it.h / 2);
      ctx.rotate((it.angle * Math.PI) / 180);
      // Shadow blur/offset are in device pixels, not affected by the mm transform.
      ctx.shadowColor = "rgba(0,0,0,.35)";
      ctx.shadowBlur = 1.6 * k;
      ctx.shadowOffsetY = 0.5 * k;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(-it.w / 2, -it.h / 2, it.w, it.h);
      ctx.shadowColor = "transparent";
      const b = Math.max(0.8, it.w * 0.055);
      drawCover(ctx, img, -it.w / 2 + b, -it.h / 2 + b, it.w - 2 * b, it.h - 2 * b);
      ctx.restore();
      return;
    }
    case "shade": {
      const g = ctx.createLinearGradient(0, it.y, 0, it.y + it.h);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,.62)");
      ctx.fillStyle = g;
      ctx.fillRect(it.x, it.y, it.w, it.h);
      return;
    }
    case "cut":
      ctx.save();
      ctx.strokeStyle = it.color;
      ctx.lineWidth = Math.max(0.15, 1 / k);
      ctx.setLineDash([1.6, 1.4]);
      ctx.beginPath();
      ctx.moveTo(it.x1, it.y1);
      ctx.lineTo(it.x2, it.y2);
      ctx.stroke();
      ctx.restore();
      return;
    case "text":
      // Text is laid out in device pixels: tiny mm font sizes measure and hint badly.
      ctx.save();
      ctx.scale(1 / k, 1 / k);
      drawText(ctx, scaleText(it, k), fonts);
      ctx.restore();
      return;
  }
}

/**
 * Cover-crop, centred horizontally. Vertically it leans up — a little for landscapes
 * (horizons), a lot when a tall portrait is cut into a wide/square box (faces sit high).
 */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const r = w / h;
  const ir = img.naturalWidth / img.naturalHeight;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (ir > r) sw = sh * r;
  else sh = sw / r;
  const sx = (img.naturalWidth - sw) / 2;
  const sy = (img.naturalHeight - sh) * (ir < 0.8 && ir < r ? 0.22 : 0.42);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

type TextItem = Extract<Item, { kind: "text" }>;

const scaleText = (it: TextItem, k: number): TextItem => ({
  ...it,
  x: it.x * k,
  y: it.y * k,
  w: it.w * k,
  h: it.h * k,
  size: it.size * k,
});

/** Wraps into at most maxLines, shrinking the size until it fits the box. */
function drawText(ctx: CanvasRenderingContext2D, it: TextItem, fonts: Fonts) {
  const text = it.upper ? it.text.toUpperCase() : it.text;
  const family = it.font === "hand" ? fonts.hand : fonts.sans;
  const weight = it.font === "hand" ? 700 : it.bold ? 600 : 400;
  const lh = it.font === "hand" ? 1.02 : 1.2;
  let size = it.size;
  let lines: string[] = [];
  for (; size >= it.size * 0.45; size *= 0.92) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (it.upper) ctx.letterSpacing = `${size * 0.12}px`;
    lines = wrap(ctx, text, it.w);
    if (lines.length <= it.maxLines && lines.length * size * lh <= it.h) break;
  }
  if (lines.length > it.maxLines) {
    lines = lines.slice(0, it.maxLines);
    let last = lines[it.maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > it.w) last = last.slice(0, -1);
    lines[it.maxLines - 1] = `${last.trimEnd()}…`;
  }
  const block = lines.length * size * lh;
  let y = it.valign === "top" ? it.y : it.valign === "bottom" ? it.y + it.h - block : it.y + (it.h - block) / 2;
  ctx.fillStyle = it.color;
  ctx.textAlign = it.align;
  ctx.textBaseline = "top";
  const x = it.align === "left" ? it.x : it.align === "right" ? it.x + it.w : it.x + it.w / 2;
  for (const line of lines) {
    ctx.fillText(line, x, y + size * (lh - 1) * 0.5);
    y += size * lh;
  }
  ctx.letterSpacing = "0px";
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxW || !cur) cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Full-resolution render of one sheet (300 ppp). */
export function renderSheet(sheet: Sheet, images: Images, fonts: Fonts, dpi = PRINT_DPI): HTMLCanvasElement {
  const k = pxPerMm(dpi);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sheet.w * k);
  canvas.height = Math.round(sheet.h * k);
  drawSheet(canvas.getContext("2d")!, sheet, k, images, fonts);
  return canvas;
}
