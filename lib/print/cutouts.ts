"use client";
// Magazine cut-out lettering ("retazos de revista") for printing and cutting: the big 2027
// and the owner's phrases, each letter (or word) on its own scrap of paper with a random
// face, colour, tilt and scissor-cut edge. Laid out in mm, drawn at 300 ppp.

export type CutoutMode = "letras" | "palabras" | "mixto";
export type CutoutSize = "s" | "m" | "l";
export type CutoutPalette = "color" | "bn" | "pastel";
/** aireado: one centred block per phrase · compacto: phrases flow one after another, tight
 * gaps, small margins · una: compacto with the letters scaled so everything fits one sheet. */
export type CutoutFit = "aireado" | "compacto" | "una";

export type CutoutOpts = {
  W: number; // sheet mm
  H: number;
  mode: CutoutMode;
  size: CutoutSize;
  palette: CutoutPalette;
  big2027: boolean;
  phrases: string[];
  seed: number;
  fit: CutoutFit;
};

type Face = { v: string; style: string; weight: number; caps?: boolean };
/** CSS variables from lib/print/cutout-fonts.ts (+ the app's Inter/Caveat). */
const FACES: Face[] = [
  { v: "--cf-abril", style: "normal", weight: 400 },
  { v: "--cf-alfa", style: "normal", weight: 400 },
  { v: "--cf-anton", style: "normal", weight: 400 },
  { v: "--cf-archivo", style: "normal", weight: 400 },
  { v: "--cf-bebas", style: "normal", weight: 400, caps: true },
  { v: "--cf-bungee", style: "normal", weight: 400, caps: true },
  { v: "--cf-courier", style: "normal", weight: 700 },
  { v: "--cf-dmserif", style: "italic", weight: 400 },
  { v: "--cf-marker", style: "normal", weight: 400 },
  { v: "--cf-playfair", style: "normal", weight: 900 },
  { v: "--cf-playfair", style: "italic", weight: 900 },
  { v: "--cf-shrikhand", style: "normal", weight: 400 },
  { v: "--cf-elite", style: "normal", weight: 400 },
  { v: "--cf-ultra", style: "normal", weight: 400 },
  { v: "--font-caveat", style: "normal", weight: 700 },
];

const PALETTES: Record<CutoutPalette, [string, string][]> = {
  color: [
    ["#FFFFFF", "#111111"],
    ["#111111", "#FFFFFF"],
    ["#F4E04D", "#111111"],
    ["#E2463A", "#FFFFFF"],
    ["#F7F1E3", "#1F3A93"],
    ["#1F3A93", "#F7F1E3"],
    ["#F4B6C2", "#7A1F3D"],
    ["#C9E4CA", "#1E4D2B"],
    ["#D9B38C", "#2A1E16"],
    ["#FFFFFF", "#E2463A"],
    ["#EAE6DF", "#333333"],
    ["#2F7D4F", "#FFFFFF"],
    ["#F28C28", "#111111"],
  ],
  bn: [
    ["#FFFFFF", "#111111"],
    ["#111111", "#FFFFFF"],
    ["#EAE6DF", "#222222"],
    ["#D7D3CC", "#111111"],
    ["#FFFFFF", "#555555"],
    ["#3A3A3A", "#F2F2F2"],
  ],
  pastel: [
    ["#FBE3E8", "#8A2D4B"],
    ["#E3F0FB", "#23507A"],
    ["#E8F5E1", "#2E6B3A"],
    ["#FFF4CC", "#7A5B00"],
    ["#EFE3FB", "#5B2D8A"],
    ["#FFFFFF", "#E2765C"],
    ["#FDE7DA", "#B9543C"],
  ],
};

export type Fonts = string[]; // resolved family per FACES index

/** Resolves the next/font families (hashed names) and waits for them. */
export async function loadCutoutFonts(scope: Element): Promise<Fonts> {
  const css = getComputedStyle(scope);
  const fams = FACES.map((f) => css.getPropertyValue(f.v).trim() || "serif");
  await Promise.all(
    FACES.map((f, i) => document.fonts.load(`${f.style} ${f.weight} 40px ${fams[i]}`, "Mi 2027 ÁÉÑáéñ")),
  ).catch(() => undefined);
  return fams;
}

export type Token = {
  text: string;
  face: number;
  size: number; // font size, mm
  bg: string;
  ink: string;
  rot: number; // degrees
  x: number; // scrap box, mm (before rotation)
  y: number;
  w: number;
  h: number;
  tx: number; // text origin inside the box (alphabetic baseline), mm
  ty: number;
  seed: number;
  dots: boolean;
};
export type CutoutSheet = { w: number; h: number; tokens: Token[] };

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let measureCtx: CanvasRenderingContext2D | null = null;
function metrics(text: string, face: number, fonts: Fonts) {
  measureCtx ??= document.createElement("canvas").getContext("2d")!;
  const f = FACES[face];
  measureCtx.font = `${f.style} ${f.weight} 100px ${fonts[face]}`;
  const m = measureCtx.measureText(text);
  return {
    left: m.actualBoundingBoxLeft,
    right: m.actualBoundingBoxRight,
    asc: m.actualBoundingBoxAscent,
    desc: m.actualBoundingBoxDescent,
  };
}

/** One scrap: picks face/colours/tilt and measures the ink box. */
function scrap(text: string, size: number, rand: () => number, fonts: Fonts, palette: [string, string][], letter: boolean, tight = false): Token {
  const face = Math.floor(rand() * FACES.length);
  let t = text;
  if (FACES[face].caps) t = t.toUpperCase();
  else if (letter && /\p{L}/u.test(t)) t = rand() < 0.55 ? t.toUpperCase() : t.toLowerCase();
  const s = size * (letter ? (tight ? 0.92 + rand() * 0.18 : 0.85 + rand() * 0.4) : 0.92 + rand() * 0.16);
  const m = metrics(t, face, fonts);
  const k = s / 100;
  const inkW = Math.max((m.left + m.right) * k, s * 0.25);
  const inkH = Math.max((m.asc + m.desc) * k, s * 0.3);
  const padX = s * (0.12 + rand() * 0.14);
  const padY = s * (0.1 + rand() * 0.12);
  const [bg, ink] = palette[Math.floor(rand() * palette.length)];
  return {
    text: t,
    face,
    size: s,
    bg,
    ink,
    rot: (rand() * 2 - 1) * (letter ? 7 : 3),
    x: 0,
    y: 0,
    w: inkW + padX * 2,
    h: inkH + padY * 2,
    tx: padX + m.left * k,
    ty: padY + m.asc * k,
    seed: Math.floor(rand() * 1e9),
    dots: rand() < 0.15,
  };
}

/** lead: space before this word when it isn't first on its line (wider between phrases). */
type Word = { tokens: Token[]; w: number; gap: number; lead?: number };

function words(text: string, size: number, mode: CutoutMode, rand: () => number, fonts: Fonts, palette: [string, string][], tight = false): Word[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const asLetters = mode === "letras" || (mode === "mixto" && rand() < 0.5);
      const tokens = asLetters
        ? [...w].map((ch) => scrap(ch, size, rand, fonts, palette, true, tight))
        : [scrap(w, size, rand, fonts, palette, false, tight)];
      const gap = size * (asLetters ? 0.14 : 0.08);
      return { tokens, gap, w: tokens.reduce((a, t) => a + t.w, 0) + gap * (tokens.length - 1) };
    });
}

/** Splits words into lines no wider than maxW (shrinking any word that's too wide). With
 * `split`, a letter-by-letter word that doesn't fit is broken across lines (saves paper). */
function lines(ws: Word[], maxW: number, space: number, split = false) {
  const wordW = (w: Word) => w.tokens.reduce((a, t) => a + t.w, 0) + w.gap * (w.tokens.length - 1);
  for (const w of ws)
    if (w.w > maxW && !(split && w.tokens.length > 1)) {
      const k = maxW / w.w;
      for (const t of w.tokens) {
        t.w *= k;
        t.h *= k;
        t.tx *= k;
        t.ty *= k;
        t.size *= k;
      }
      w.gap *= k;
      w.w = maxW;
    }
  const out: Word[][] = [];
  let cur: Word[] = [];
  let x = 0;
  const queue = [...ws];
  while (queue.length) {
    const w = queue.shift()!;
    const gap = cur.length ? (w.lead ?? space) : 0;
    if (x + gap + w.w <= maxW || (!cur.length && !(split && w.tokens.length > 1))) {
      x += gap + w.w;
      cur.push(w);
      continue;
    }
    if (split && w.tokens.length > 1) {
      // Take as many letters as fit on this line (at least 2, so no lone letter at the end).
      let n = 0;
      let used = x + gap;
      while (n < w.tokens.length && used + w.tokens[n].w + (n ? w.gap : 0) <= maxW) used += w.tokens[n++].w + (n > 1 ? w.gap : 0);
      if (n >= 2 && w.tokens.length - n >= 2) {
        const head: Word = { ...w, tokens: w.tokens.slice(0, n) };
        head.w = wordW(head);
        const tail: Word = { ...w, tokens: w.tokens.slice(n), lead: undefined };
        tail.w = wordW(tail);
        cur.push(head);
        out.push(cur);
        cur = [];
        x = 0;
        queue.unshift(tail);
        continue;
      }
      if (!cur.length) {
        // Wider than the sheet on its own line and can't split nicely: take what fits.
        const m = Math.max(1, n);
        const head: Word = { ...w, tokens: w.tokens.slice(0, m) };
        head.w = wordW(head);
        out.push([head]);
        if (m < w.tokens.length) {
          const tail: Word = { ...w, tokens: w.tokens.slice(m), lead: undefined };
          tail.w = wordW(tail);
          queue.unshift(tail);
        }
        continue;
      }
    }
    out.push(cur);
    cur = [];
    x = 0;
    queue.unshift(w);
  }
  if (cur.length) out.push(cur);
  return out;
}

export function buildCutouts(o: CutoutOpts, fonts: Fonts): CutoutSheet[] {
  if (o.fit === "aireado") return layout(o, fonts, 1);
  if (o.fit === "compacto") {
    // If shrinking the letters a little (≤ 18 %) saves a sheet, do it.
    const full = layout(o, fonts, 1);
    if (full.length < 2 || layout(o, fonts, 0.82).length >= full.length) return full;
    let lo = 0.82;
    let hi = 1;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      if (layout(o, fonts, mid).length < full.length) lo = mid;
      else hi = mid;
    }
    return layout(o, fonts, lo);
  }
  // Largest letter scale (up to 1.6×) that still fits on a single sheet.
  let lo = 0.15;
  let hi = 1.6;
  if (layout(o, fonts, hi).length <= 1) return layout(o, fonts, hi);
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (layout(o, fonts, mid).length <= 1) lo = mid;
    else hi = mid;
  }
  return layout(o, fonts, lo);
}

function layout(o: CutoutOpts, fonts: Fonts, scale: number): CutoutSheet[] {
  const tight = o.fit !== "aireado";
  const rand = rng(o.seed * 7919 + 17);
  const short = Math.min(o.W, o.H);
  const margin = tight ? clamp(short * 0.03, 2.5, 6) : clamp(short * 0.05, 3, 10);
  const contentW = o.W - margin * 2;
  const contentH = o.H - margin * 2;
  const base = (o.W / { s: 26, m: 18, l: 12 }[o.size]) * (o.W > o.H ? 0.8 : 1) * scale;
  const palette = PALETTES[o.palette];
  const rowGap = base * (tight ? 0.16 : 0.35);
  const blockGap = tight ? rowGap : base * 0.9;
  const space = base * (tight ? 0.3 : 0.45);

  type Line = { words: Word[]; w: number; h: number; center?: boolean };
  type Block = Line[];
  const blocks: Block[] = [];
  const toBlock = (ls: Word[][], sp: number): Block =>
    ls.map((ws) => {
      const w = ws.reduce((a, x) => a + x.w, 0) + sp * (ws.length - 1);
      const h = Math.max(...ws.flatMap((x) => x.tokens.map((t) => t.h)));
      return { words: ws, w, h };
    });

  if (o.big2027) {
    // Four big digits across the sheet (letters, whatever the mode).
    let size = Math.min(contentW / 3.3, contentH * (tight ? 0.26 : 0.42)) * Math.min(1, scale);
    let ws = words("2027", size, "letras", rand, fonts, palette);
    const fit = contentW / ((ws[0].w + size * 0.36) * 1.08);
    if (fit < 1) {
      size *= fit;
      ws = words("2027", size, "letras", rand, fonts, palette);
    }
    for (const w of ws) w.gap = size * 0.12;
    ws[0].w = ws[0].tokens.reduce((a, t) => a + t.w, 0) + ws[0].gap * 3;
    blocks.push(toBlock(lines(ws, contentW, 0), 0).map((l) => ({ ...l, center: true })));
  }
  const texts = o.phrases.map((p) => p.trim()).filter(Boolean);
  if (tight) {
    // One stream: phrases follow each other on the same line, a wider gap between them.
    const ws: Word[] = [];
    texts.forEach((t, i) => {
      const pw = words(t, base, o.mode, rand, fonts, palette, true);
      if (i > 0 && pw[0]) pw[0].lead = space * 1.8;
      ws.push(...pw);
    });
    if (ws.length) blocks.push(toBlock(lines(ws, contentW, space, true), space));
  } else {
    for (const t of texts) blocks.push(toBlock(lines(words(t, base, o.mode, rand, fonts, palette), contentW, space), space));
  }

  // Place blocks top-down; a block that doesn't fit on the rest of the sheet starts a new one
  // (compacto: only lines matter, a block may continue on the next sheet).
  const sheets: CutoutSheet[] = [];
  let sheet: CutoutSheet = { w: o.W, h: o.H, tokens: [] };
  let y = margin;
  const blockH = (b: Block) => b.reduce((a, l) => a + l.h, 0) + rowGap * (b.length - 1);
  for (const b of blocks) {
    if (!tight && sheet.tokens.length && y + blockH(b) > o.H - margin) {
      sheets.push(sheet);
      sheet = { w: o.W, h: o.H, tokens: [] };
      y = margin;
    }
    for (const line of b) {
      if (sheet.tokens.length && y + line.h > o.H - margin + 0.01) {
        sheets.push(sheet);
        sheet = { w: o.W, h: o.H, tokens: [] };
        y = margin;
      }
      const used = line.words.reduce((a, w, i) => a + w.w + (i ? (w.lead ?? space) : 0), 0);
      // compacto: left-aligned rows (the 2027 row stays centred).
      let x = margin + (tight && !line.center ? 0 : (contentW - used) / 2);
      line.words.forEach((w, i) => {
        if (i) x += w.lead ?? space;
        for (const t of w.tokens) {
          t.x = x;
          t.y = y + (line.h - t.h) / 2 + (rand() * 2 - 1) * t.h * 0.06;
          sheet.tokens.push(t);
          x += t.w + w.gap;
        }
        x -= w.gap;
      });
      y += line.h + rowGap;
    }
    y += blockGap - rowGap;
  }
  if (sheet.tokens.length) sheets.push(sheet);
  return sheets;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Scissor-cut outline: the box corners and edges nudged a little at random. */
function cutPath(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, k: number) {
  const r = rng(seed);
  const j = Math.min(w, h) * 0.035;
  const pts: [number, number][] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / Math.max(w, h) * 2.2));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([x0 + (x1 - x0) * t + (r() * 2 - 1) * j, y0 + (y1 - y0) * t + (r() * 2 - 1) * j]);
    }
  };
  edge(0, 0, w, 0);
  edge(w, 0, w, h);
  edge(w, h, 0, h);
  edge(0, h, 0, 0);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
  ctx.closePath();
}

/** Draws a sheet; k = px per mm. Everything is drawn in pixel space (crisp text at any scale). */
export function drawCutoutSheet(ctx: CanvasRenderingContext2D, s: CutoutSheet, k: number, fonts: Fonts) {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, s.w * k, s.h * k);
  for (const t of s.tokens) {
    ctx.save();
    ctx.translate((t.x + t.w / 2) * k, (t.y + t.h / 2) * k);
    ctx.rotate((t.rot * Math.PI) / 180);
    ctx.translate((-t.w / 2) * k, (-t.h / 2) * k);
    cutPath(ctx, t.w, t.h, t.seed, k);
    ctx.fillStyle = t.bg;
    ctx.fill();
    if (t.dots) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = t.ink;
      ctx.globalAlpha = 0.13;
      const step = Math.max(0.9, t.size * 0.09);
      for (let yy = 0; yy < t.h; yy += step)
        for (let xx = (yy / step) % 2 ? step / 2 : 0; xx < t.w; xx += step) {
          ctx.beginPath();
          ctx.arc(xx * k, yy * k, step * 0.22 * k, 0, Math.PI * 2);
          ctx.fill();
        }
      ctx.restore();
    }
    if (t.bg === "#FFFFFF" || t.bg === "#F7F1E3" || t.bg === "#EAE6DF") {
      ctx.strokeStyle = "rgba(0,0,0,.18)";
      ctx.lineWidth = Math.max(1, 0.18 * k);
      ctx.stroke();
    }
    const f = FACES[t.face];
    ctx.font = `${f.style} ${f.weight} ${t.size * k}px ${fonts[t.face]}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = t.ink;
    ctx.fillText(t.text, t.tx * k, t.ty * k);
    ctx.restore();
  }
}

export function renderCutoutSheet(s: CutoutSheet, fonts: Fonts, dpi = 300): HTMLCanvasElement {
  const k = dpi / 25.4;
  const c = document.createElement("canvas");
  c.width = Math.round(s.w * k);
  c.height = Math.round(s.h * k);
  drawCutoutSheet(c.getContext("2d")!, s, k, fonts);
  return c;
}
