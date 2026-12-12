"use client";
// Cut-out lettering for printing and cutting: the big 2027 and the owner's phrases, each
// letter (or word) on its own piece: magazine scraps, newspaper, label-maker tape, washi
// tape, stickers, rubber stamps, wooden tiles or handwritten cards. Laid out in mm, drawn at
// 300 ppp.

export type CutoutMode = "letras" | "palabras" | "mixto";
export type CutoutSize = "s" | "m" | "l";
export type CutoutPalette = "color" | "bn" | "pastel";
/** aireado: one centred block per phrase · compacto: phrases flow one after another, tight
 * gaps, small margins · una: compacto with the letters scaled so everything fits one sheet. */
export type CutoutFit = "aireado" | "compacto" | "una";
export type CutoutStyle = "revista" | "diario" | "etiqueta" | "washi" | "sticker" | "sello" | "ficha" | "mano";
/** "mezcla": a different style for each phrase. */
export type CutoutStyleChoice = CutoutStyle | "mezcla";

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
  style: CutoutStyleChoice;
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

// FACES indices
const F = { abril: 0, alfa: 1, anton: 2, archivo: 3, bebas: 4, bungee: 5, courier: 6, dmserif: 7, marker: 8, playfair: 9, playfairI: 10, shrikhand: 11, elite: 12, ultra: 13, caveat: 14 };

type StyleDef = {
  /** mode: follows Recorte (letter by letter / words / mixed); letter or word: always. */
  unit: "mode" | "letter" | "word";
  faces: number[];
  colors: (p: CutoutPalette) => [string, string][];
  upper?: boolean;
  /** Mixed upper/lower case per letter (ransom note). */
  mixCase?: boolean;
  rot: number; // max tilt, degrees
  pad: [number, number]; // x, y padding (× font size)
  square?: boolean;
  /** Text spacing between letters (label maker). */
  track?: boolean;
};

const ALL_FACES = FACES.map((_, i) => i);
const NEWS: [string, string][] = [
  ["#EFEBE3", "#1A1A1A"],
  ["#E8E2D6", "#1A1A1A"],
  ["#F4F1EA", "#222222"],
  ["#1A1A1A", "#EFEBE3"],
  ["#E3DDD0", "#7A1F1F"],
];
export const STYLES: Record<CutoutStyle, StyleDef> = {
  revista: { unit: "mode", faces: ALL_FACES, colors: (p) => PALETTES[p], mixCase: true, rot: 7, pad: [0.12, 0.1] },
  diario: {
    unit: "mode",
    faces: [F.playfair, F.playfairI, F.dmserif, F.elite, F.courier, F.abril, F.alfa, F.anton],
    colors: () => NEWS,
    mixCase: true,
    rot: 4,
    pad: [0.12, 0.1],
  },
  etiqueta: {
    unit: "word",
    faces: [F.archivo, F.anton, F.bebas],
    colors: (p) =>
      p === "bn"
        ? [["#111111", "#FFFFFF"], ["#3A3A3A", "#FFFFFF"]]
        : p === "pastel"
          ? [["#F4B6C2", "#4A1528"], ["#BFD9F2", "#14314F"], ["#C9E4CA", "#163A20"], ["#FFF1A8", "#3A2E00"]]
          : [["#111111", "#FFFFFF"], ["#C8322E", "#FFFFFF"], ["#1F3A93", "#FFFFFF"], ["#2F7D4F", "#FFFFFF"], ["#F4E04D", "#111111"]],
    upper: true,
    rot: 2,
    pad: [0.3, 0.16],
    track: true,
  },
  washi: {
    unit: "word",
    faces: [F.marker, F.caveat],
    colors: (p) =>
      p === "bn"
        ? [["#E6E1D8", "#1A1A1A"], ["#D9D3C7", "#1A1A1A"], ["#F2EFEA", "#333333"]]
        : p === "pastel"
          ? [["#F7D3DC", "#5B1E33"], ["#D3E6F7", "#173A5E"], ["#D8EED3", "#1E4D2B"], ["#FBEFC2", "#4A3A00"], ["#E6DAF5", "#3D1E66"]]
          : [["#F28C9B", "#2A1E16"], ["#7FC4E8", "#14314F"], ["#9CD49A", "#163A20"], ["#F6D55C", "#2A1E16"], ["#D9B38C", "#2A1E16"], ["#F2A65A", "#2A1E16"]],
    rot: 4,
    pad: [0.4, 0.2],
  },
  sticker: {
    unit: "letter",
    faces: [F.bungee, F.shrikhand, F.alfa, F.archivo, F.ultra, F.abril],
    colors: (p) =>
      p === "bn"
        ? [["", "#111111"], ["", "#444444"]]
        : p === "pastel"
          ? [["", "#E89AAE"], ["", "#7FB2E0"], ["", "#86C495"], ["", "#E8C25A"], ["", "#B49AE0"]]
          : [["", "#E2463A"], ["", "#1F3A93"], ["", "#2F7D4F"], ["", "#F28C28"], ["", "#C2185B"], ["", "#00897B"], ["", "#F4C20D"]],
    upper: true,
    rot: 9,
    pad: [0.2, 0.18],
  },
  sello: {
    unit: "word",
    faces: [F.elite, F.courier, F.archivo, F.alfa],
    colors: (p) =>
      p === "bn" ? [["", "#1A1A1A"]] : p === "pastel" ? [["", "#E2765C"], ["", "#3E8E9A"]] : [["", "#C8322E"], ["", "#2A4A9A"], ["", "#2F7D4F"]],
    upper: true,
    rot: 6,
    pad: [0.32, 0.26],
  },
  ficha: {
    unit: "letter",
    faces: [F.alfa, F.archivo, F.playfair],
    colors: () => [["#E8CFA0", "#2A1E16"], ["#E2C690", "#2A1E16"], ["#EDD9B3", "#2A1E16"]],
    upper: true,
    rot: 3,
    pad: [0.2, 0.2],
    square: true,
  },
  mano: {
    unit: "word",
    faces: [F.caveat, F.marker],
    colors: (p) =>
      p === "pastel"
        ? [["#FFF4A3", "#2A1E16"], ["#FBD3E0", "#2A1E16"], ["#CDEBF7", "#1F2A5A"], ["#D8F2C9", "#1E4D2B"]]
        : p === "bn"
          ? [["#FFFFFF", "#111111"], ["#F2EFEA", "#111111"]]
          : [["#FFFFFF", "#1F2A5A"], ["#FFFFFF", "#111111"], ["#D9B38C", "#2A1E16"], ["#FFF4A3", "#2A1E16"]],
    rot: 3,
    pad: [0.3, 0.22],
  },
};
export const STYLE_IDS = Object.keys(STYLES) as CutoutStyle[];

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
  style: CutoutStyle;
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

type Gen = { rand: () => number; fonts: Fonts; palette: CutoutPalette; tight: boolean; style: CutoutStyle };

/** One piece: picks face/colours/tilt for its style and measures the ink box. */
function scrap(text: string, size: number, g: Gen, letter: boolean): Token {
  const { rand } = g;
  const st = STYLES[g.style];
  const face = st.faces[Math.floor(rand() * st.faces.length)];
  let t = text;
  if (st.upper || FACES[face].caps) t = t.toUpperCase();
  else if (st.mixCase && letter && /\p{L}/u.test(t)) t = rand() < 0.55 ? t.toUpperCase() : t.toLowerCase();
  if (st.track && t.length > 1) t = [...t].join("\u200A");
  const jitter = st.mixCase ? (letter ? (g.tight ? [0.92, 0.18] : [0.85, 0.4]) : [0.92, 0.16]) : [0.97, 0.06];
  const s = size * (jitter[0] + rand() * jitter[1]);
  const m = metrics(t, face, g.fonts);
  const k = s / 100;
  const inkW = Math.max((m.left + m.right) * k, s * 0.25);
  const inkH = Math.max((m.asc + m.desc) * k, s * 0.3);
  let padX = s * (st.pad[0] + rand() * 0.1);
  let padY = s * (st.pad[1] + rand() * 0.08);
  let w = inkW + padX * 2;
  let h = inkH + padY * 2;
  if (st.square) {
    const side = Math.max(w, h, s * 1.05);
    padX += (side - w) / 2;
    padY += (side - h) / 2;
    w = h = side;
  }
  const colors = st.colors(g.palette);
  const [bg, ink] = colors[Math.floor(rand() * colors.length)];
  return {
    text: t,
    face,
    size: s,
    bg,
    ink,
    rot: (rand() * 2 - 1) * (letter ? st.rot : Math.min(st.rot, 3)),
    x: 0,
    y: 0,
    w,
    h,
    tx: padX + m.left * k,
    ty: padY + m.asc * k,
    seed: Math.floor(rand() * 1e9),
    dots: rand() < 0.15,
    style: g.style,
  };
}

/** lead: space before this word when it isn't first on its line (wider between phrases). */
type Word = { tokens: Token[]; w: number; gap: number; lead?: number };

function words(text: string, size: number, mode: CutoutMode, g: Gen): Word[] {
  const unit = STYLES[g.style].unit;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const asLetters =
        unit === "letter" || (unit === "mode" && (mode === "letras" || (mode === "mixto" && g.rand() < 0.5)));
      const tokens = asLetters ? [...w].map((ch) => scrap(ch, size, g, true)) : [scrap(w, size, g, false)];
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
  const styleFor = (): CutoutStyle => (o.style === "mezcla" ? STYLE_IDS[Math.floor(rand() * STYLE_IDS.length)] : o.style);
  const gen = (tight: boolean): Gen => ({ rand, fonts, palette: o.palette, tight, style: styleFor() });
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
    const g = gen(false);
    let ws = words("2027", size, "letras", g);
    const fit = contentW / ((ws[0].w + size * 0.36) * 1.08);
    if (fit < 1) {
      size *= fit;
      ws = words("2027", size, "letras", g);
    }
    for (const w of ws) w.gap = size * 0.12;
    ws[0].w = ws[0].tokens.reduce((a, t) => a + t.w, 0) + ws[0].gap * (ws[0].tokens.length - 1);
    blocks.push(toBlock(lines(ws, contentW, 0), 0).map((l) => ({ ...l, center: true })));
  }
  const texts = o.phrases.map((p) => p.trim()).filter(Boolean);
  if (tight) {
    // One stream: phrases follow each other on the same line, a wider gap between them.
    const ws: Word[] = [];
    texts.forEach((t, i) => {
      const pw = words(t, base, o.mode, gen(true));
      if (i > 0 && pw[0]) pw[0].lead = space * 1.8;
      ws.push(...pw);
    });
    if (ws.length) blocks.push(toBlock(lines(ws, contentW, space, true), space));
  } else {
    for (const t of texts) blocks.push(toBlock(lines(words(t, base, o.mode, gen(false)), contentW, space), space));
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

const LIGHT = new Set(["#FFFFFF", "#F7F1E3", "#EAE6DF", "#EFEBE3", "#E8E2D6", "#F4F1EA", "#F2EFEA", "#E6E1D8", "#E3DDD0"]);
const CUT = "rgba(0,0,0,.18)";

/** Draws a sheet; k = px per mm. Everything is drawn in pixel space (crisp text at any scale). */
export function drawCutoutSheet(ctx: CanvasRenderingContext2D, s: CutoutSheet, k: number, fonts: Fonts) {
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, s.w * k, s.h * k);
  for (const t of s.tokens) {
    ctx.save();
    ctx.translate((t.x + t.w / 2) * k, (t.y + t.h / 2) * k);
    ctx.rotate((t.rot * Math.PI) / 180);
    ctx.translate((-t.w / 2) * k, (-t.h / 2) * k);
    PIECES[t.style](ctx, t, k);
    const f = FACES[t.face];
    ctx.font = `${f.style} ${f.weight} ${t.size * k}px ${fonts[t.face]}`;
    ctx.textBaseline = "alphabetic";
    TEXT[t.style](ctx, t, k);
    if (t.style === "sello") distress(ctx, t, k);
    ctx.restore();
  }
}

type Paint = (ctx: CanvasRenderingContext2D, t: Token, k: number) => void;
const hairline = (k: number) => Math.max(1, 0.18 * k);

/** Background piece per style (in the token's local box, px). */
const PIECES: Record<CutoutStyle, Paint> = {
  revista(ctx, t, k) {
    cutPath(ctx, t.w, t.h, t.seed, k);
    ctx.fillStyle = t.bg;
    ctx.fill();
    if (t.dots) dots(ctx, t, k);
    if (LIGHT.has(t.bg)) {
      ctx.strokeStyle = CUT;
      ctx.lineWidth = hairline(k);
      ctx.stroke();
    }
  },
  diario(ctx, t, k) {
    cutPath(ctx, t.w, t.h, t.seed, k);
    ctx.fillStyle = t.bg;
    ctx.fill();
    // faint column of body text behind the headline letters
    ctx.save();
    ctx.clip();
    ctx.fillStyle = t.ink;
    ctx.globalAlpha = 0.09;
    const r = rng(t.seed + 3);
    const step = Math.max(0.7, t.size * 0.11);
    for (let y = step * 0.6; y < t.h; y += step) {
      let x = 0;
      while (x < t.w) {
        const len = step * (1.5 + r() * 4);
        ctx.fillRect(x * k, y * k, Math.min(len, t.w - x) * k, step * 0.35 * k);
        x += len + step * 0.6;
      }
    }
    ctx.restore();
    if (LIGHT.has(t.bg)) {
      ctx.strokeStyle = CUT;
      ctx.lineWidth = hairline(k);
      ctx.stroke();
    }
  },
  etiqueta(ctx, t, k) {
    ctx.beginPath();
    ctx.roundRect(0, 0, t.w * k, t.h * k, t.h * 0.12 * k);
    ctx.fillStyle = t.bg;
    ctx.fill();
    // plastic sheen along the top
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.fillRect(0, t.h * 0.08 * k, t.w * k, t.h * 0.12 * k);
  },
  washi(ctx, t, k) {
    // tape strip with torn zigzag ends
    const r = rng(t.seed);
    const z = Math.min(t.h * 0.12, t.w * 0.05);
    const n = 6;
    ctx.beginPath();
    ctx.moveTo(z * k, 0);
    ctx.lineTo((t.w - z) * k, 0);
    for (let i = 1; i <= n; i++) ctx.lineTo((t.w - (i % 2 ? 0 : z) - r() * z * 0.4) * k, ((t.h * i) / n) * k);
    ctx.lineTo(z * k, t.h * k);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(((i % 2 ? 0 : z) + r() * z * 0.4) * k, ((t.h * i) / n) * k);
    ctx.closePath();
    ctx.fillStyle = t.bg;
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
    // diagonal stripes
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = t.h * 0.08 * k;
    for (let x = -t.h; x < t.w + t.h; x += t.h * 0.35) {
      ctx.beginPath();
      ctx.moveTo(x * k, 0);
      ctx.lineTo((x + t.h) * k, t.h * k);
      ctx.stroke();
    }
    ctx.restore();
  },
  sticker() {
    /* the letter itself is the sticker (outline drawn with the text) */
  },
  sello(ctx, t, k) {
    const inset = t.size * 0.08;
    ctx.strokeStyle = t.ink;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = t.size * 0.07 * k;
    ctx.strokeRect(inset * k, inset * k, (t.w - inset * 2) * k, (t.h - inset * 2) * k);
    ctx.lineWidth = t.size * 0.025 * k;
    const i2 = inset + t.size * 0.13;
    ctx.strokeRect(i2 * k, i2 * k, (t.w - i2 * 2) * k, (t.h - i2 * 2) * k);
    ctx.globalAlpha = 1;
  },
  ficha(ctx, t, k) {
    const r = t.w * 0.12 * k;
    ctx.beginPath();
    ctx.roundRect(0, 0, t.w * k, t.h * k, r);
    const g = ctx.createLinearGradient(0, 0, t.w * k, t.h * k);
    g.addColorStop(0, "#F0DDB8");
    g.addColorStop(1, t.bg);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // grain
    const rr = rng(t.seed);
    ctx.strokeStyle = "rgba(120,80,30,.13)";
    ctx.lineWidth = Math.max(1, 0.15 * k);
    for (let i = 0; i < 7; i++) {
      const y = rr() * t.h;
      ctx.beginPath();
      ctx.moveTo(0, y * k);
      ctx.bezierCurveTo(t.w * 0.3 * k, (y + (rr() - 0.5) * 2) * k, t.w * 0.7 * k, (y + (rr() - 0.5) * 2) * k, t.w * k, (y + (rr() - 0.5)) * k);
      ctx.stroke();
    }
    // bevel: darker bottom edge
    ctx.fillStyle = "rgba(90,60,20,.22)";
    ctx.fillRect(0, t.h * 0.9 * k, t.w * k, t.h * 0.1 * k);
    ctx.restore();
    ctx.strokeStyle = "rgba(90,60,20,.35)";
    ctx.lineWidth = hairline(k);
    ctx.stroke();
  },
  mano(ctx, t, k) {
    ctx.beginPath();
    ctx.rect(0, 0, t.w * k, t.h * k);
    ctx.fillStyle = t.bg;
    ctx.fill();
    if (t.bg === "#FFFFFF") {
      // index card: blue rules + red margin
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "rgba(70,110,180,.35)";
      ctx.lineWidth = Math.max(1, 0.15 * k);
      for (let y = t.ty + t.size * 0.12; y > 0; y -= t.size * 0.42) {
        ctx.beginPath();
        ctx.moveTo(0, y * k);
        ctx.lineTo(t.w * k, y * k);
        ctx.stroke();
      }
      for (let y = t.ty + t.size * 0.54; y < t.h; y += t.size * 0.42) {
        ctx.beginPath();
        ctx.moveTo(0, y * k);
        ctx.lineTo(t.w * k, y * k);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(220,70,70,.45)";
      ctx.beginPath();
      ctx.moveTo(t.size * 0.18 * k, 0);
      ctx.lineTo(t.size * 0.18 * k, t.h * k);
      ctx.stroke();
      ctx.restore();
    }
    if (LIGHT.has(t.bg)) {
      ctx.strokeStyle = CUT;
      ctx.lineWidth = hairline(k);
      ctx.stroke();
    }
  },
};

const plainText: Paint = (ctx, t, k) => {
  ctx.fillStyle = t.ink;
  ctx.fillText(t.text, t.tx * k, t.ty * k);
};
const TEXT: Record<CutoutStyle, Paint> = {
  revista: plainText,
  diario: plainText,
  washi: plainText,
  mano: plainText,
  ficha: plainText,
  etiqueta(ctx, t, k) {
    // embossed: dark offset, then the light letters
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillText(t.text, (t.tx + t.size * 0.025) * k, (t.ty + t.size * 0.035) * k);
    plainText(ctx, t, k);
  },
  sticker(ctx, t, k) {
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#C9C1B7"; // cut line
    ctx.lineWidth = t.size * 0.3 * k;
    ctx.strokeText(t.text, t.tx * k, t.ty * k);
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = t.size * 0.25 * k;
    ctx.strokeText(t.text, t.tx * k, t.ty * k);
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.fillText(t.text, (t.tx + t.size * 0.03) * k, (t.ty + t.size * 0.03) * k);
    plainText(ctx, t, k);
  },
  sello(ctx, t, k) {
    ctx.globalAlpha = 0.9;
    plainText(ctx, t, k);
    ctx.globalAlpha = 1;
  },
};

function dots(ctx: CanvasRenderingContext2D, t: Token, k: number) {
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

/** Rubber stamp: white specks where the ink didn't take (the sheet is white). */
function distress(ctx: CanvasRenderingContext2D, t: Token, k: number) {
  const r = rng(t.seed + 9);
  ctx.fillStyle = "#FFFFFF";
  const n = Math.round(t.w * t.h * 0.9);
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = 0.5 + r() * 0.5;
    ctx.beginPath();
    ctx.arc(r() * t.w * k, r() * t.h * k, (0.05 + r() * 0.18) * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function renderCutoutSheet(s: CutoutSheet, fonts: Fonts, dpi = 300): HTMLCanvasElement {
  const k = dpi / 25.4;
  const c = document.createElement("canvas");
  c.width = Math.round(s.w * k);
  c.height = Math.round(s.h * k);
  drawCutoutSheet(c.getContext("2d")!, s, k, fonts);
  return c;
}
