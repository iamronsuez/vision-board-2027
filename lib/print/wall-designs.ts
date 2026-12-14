// The wall's detail-view collages (Galería, Collage, Mosaico), laid out on a printed sheet.
// Same row-splitting as the wall (components/wall/collage/justify.ts), same tilt/tape per
// idea (hashUnit), so the print looks like what was on screen. Works in mm; justify() is
// fed 0.1 mm units because it rounds to whole units.
import { hashUnit, justify } from "@/components/wall/collage/justify";
import { FRAMES, type Item, type PrintOptions, type PrintPhoto, type Sheet } from "./layout";
import { DESIGN_BGS, resolveDesign, tileBox } from "@/lib/collage-design";

const U = 10; // justify units per mm
const CORK = "#C9A27E";
const INK = "#221A14";
const INK_SOFT = "#4A3A2E";
const CORAL = "#B9543C";
const PLACEHOLDER = ["#E2765C", "#D9C2AA", "#C9A27E", "#EFEAE5", "#F1ECE7"];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Area = { x: number; y: number; w: number; h: number };

/** Page background + optional "El 2027 de {name}" title; returns the area left for photos. */
function page(o: PrintOptions, W: number, H: number, bg: Item[], ink: string): { items: Item[]; area: Area } {
  const short = Math.min(W, H);
  const m = short * 0.05;
  const items: Item[] = [...bg];
  let top = m;
  if (o.header) {
    const th = clamp(short * 0.11, 7, 26);
    items.push({
      kind: "text",
      text: o.name ? `El 2027 de ${o.name}` : "Mi 2027",
      font: "hand",
      size: th * 0.85,
      color: ink,
      align: "left",
      valign: "middle",
      maxLines: 1,
      x: m,
      y: m * 0.7,
      w: W - 2 * m,
      h: th,
    });
    top = m * 0.7 + th + short * 0.02;
  }
  return { items, area: { x: m, y: top, w: W - 2 * m, h: H - top - m } };
}

function tag(items: Item[], area: string, x: number, y: number, short: number) {
  if (!area) return;
  items.push({ kind: "tag", text: area, x, y, h: clamp(short * 0.04, 2.6, 7), color: CORAL });
}

function inset(items: Item[], p: PrintPhoto, o: PrintOptions, b: { x: number; y: number; w: number; h: number }) {
  if (!o.insets || !p.inset || Math.min(b.w, b.h) < 12) return;
  const size = clamp(Math.min(b.w, b.h) * 0.32, 6, 40);
  // Top-right, so it doesn't sit on the area tag (top-left).
  items.push({ kind: "inset", src: p.inset, angle: 4, x: b.x + b.w - size * 1.1, y: b.y + size * 0.1, w: size, h: size });
}

function caption(items: Item[], p: PrintPhoto, o: PrintOptions, x: number, y: number, w: number, cap: number, color = INK) {
  const titleSize = cap * (o.phrases ? 0.2 : 0.42);
  items.push({
    kind: "text",
    text: p.title,
    font: "sans",
    size: titleSize,
    color,
    align: "left",
    valign: "top",
    maxLines: 1,
    bold: true,
    x,
    y: y + cap * 0.08,
    w,
    h: titleSize * 1.3,
  });
  if (o.phrases && p.affirmation)
    items.push({
      kind: "text",
      text: p.affirmation,
      font: "hand",
      size: cap * 0.3,
      color: INK_SOFT,
      align: "left",
      valign: "top",
      maxLines: 2,
      x,
      y: y + cap * 0.08 + titleSize * 1.4,
      w,
      h: cap * 0.66,
    });
}

/* ── Galería: justified rows, whole photos, caption under each ──────────────────── */
export function galeria(photos: PrintPhoto[], o: PrintOptions, W: number, H: number): Sheet {
  const f = FRAMES[o.frame];
  const short = Math.min(W, H);
  const { items, area } = page(o, W, H, [{ kind: "rect", x: 0, y: 0, w: W, h: H, fill: f.bg }], f.ink);
  const cap = o.phrases ? clamp(short * 0.13, 8, 30) : clamp(short * 0.06, 4, 14);
  const gap = short * 0.03;
  const rowGap = short * 0.035;
  const rows = justify(
    photos.map((p) => p.ratio),
    area.w * U,
    area.h * U,
    { gap: gap * U, rowGap: rowGap * U, padX: 0, extraY: cap * U, maxRowH: (photos.length === 1 ? area.h - cap : area.h * 0.72) * U },
  );
  const total = rows.reduce((s, r) => s + r.h / U + cap, 0) + (rows.length - 1) * rowGap;
  let y = area.y + (area.h - total) / 2;
  for (const row of rows) {
    const rw = row.items.reduce((s, it) => s + it.w / U, 0) + (row.items.length - 1) * gap;
    let x = area.x + (area.w - rw) / 2;
    for (const it of row.items) {
      const p = photos[it.i];
      const b = { x, y, w: it.w / U, h: it.h / U };
      items.push({ kind: "photo", ...b, src: p.src, key: p.key, fill: PLACEHOLDER[it.i % PLACEHOLDER.length] });
      tag(items, p.area, b.x + short * 0.02, b.y + short * 0.02, short);
      inset(items, p, o, b);
      caption(items, p, o, b.x, b.y + b.h, b.w, cap, f.ink);
      x += b.w + gap;
    }
    y += row.h / U + cap + rowGap;
  }
  return { w: W, h: H, items };
}

/* ── Collage: polaroids taped on cork, tilted (same tilt/tape as the wall) ────────── */
export function polaroids(photos: PrintPhoto[], o: PrintOptions, W: number, H: number): Sheet {
  const f = FRAMES[o.frame];
  const short = Math.min(W, H);
  const { items, area } = page(o, W, H, [{ kind: "cork", x: 0, y: 0, w: W, h: H, fill: CORK }], "#2A1E16");
  const PAD = clamp(short * 0.022, 1.2, 6);
  const LIP = o.phrases ? clamp(short * 0.12, 7, 30) : PAD * 2.5;
  const gap = short * 0.05;
  const rowGap = short * 0.06;
  // Leave room for tilt and tape around the edges.
  const inner = { x: area.x + short * 0.02, y: area.y + short * 0.03, w: area.w - short * 0.04, h: area.h - short * 0.04 };
  const rows = justify(
    photos.map((p) => p.ratio),
    inner.w * U,
    inner.h * U,
    {
      gap: gap * U,
      rowGap: rowGap * U,
      padX: PAD * U,
      extraY: (PAD + LIP) * U,
      maxRowH: (photos.length === 1 ? inner.h - PAD - LIP : inner.h * 0.66) * U,
    },
  );
  const total = rows.reduce((s, r) => s + r.h / U + PAD + LIP, 0) + (rows.length - 1) * rowGap;
  let y = inner.y + (inner.h - total) / 2;
  for (const row of rows) {
    const fws = row.items.map((it) => it.w / U + PAD * 2);
    const rw = fws.reduce((a, b) => a + b, 0) + (row.items.length - 1) * gap;
    let x = inner.x + (inner.w - rw) / 2;
    row.items.forEach((it, k) => {
      const p = photos[it.i];
      const w = it.w / U;
      const h = it.h / U;
      const fw = fws[k];
      const fh = h + PAD + LIP;
      const tilt = hashUnit(p.key) * 2.6;
      const dy = hashUnit(p.key, 7) * short * 0.012;
      const tapeW = Math.min(fw * 0.45, short * 0.2);
      const tapeH = tapeW * 0.28;
      const kids: Item[] = [
        { kind: "rect", x: -fw / 2, y: -fh / 2, w: fw, h: fh, fill: f.bg === "#E2765C" ? "#FFFFFF" : f.bg, shadow: true },
        { kind: "photo", x: -fw / 2 + PAD, y: -fh / 2 + PAD, w, h, src: p.src, key: p.key, fill: PLACEHOLDER[it.i % PLACEHOLDER.length] },
      ];
      inset(kids, p, o, { x: -fw / 2 + PAD, y: -fh / 2 + PAD, w, h });
      if (o.phrases)
        kids.push(
          {
            kind: "text",
            text: p.affirmation || p.title,
            font: "hand",
            size: LIP * 0.3,
            color: f.ink === "#FFFFFF" ? INK : f.ink,
            align: "center",
            valign: "middle",
            maxLines: 2,
            x: -fw / 2 + PAD,
            y: fh / 2 - LIP + LIP * 0.06,
            w,
            h: LIP * 0.64,
          },
          {
            kind: "text",
            text: p.area,
            font: "sans",
            size: LIP * 0.13,
            color: CORAL,
            align: "center",
            valign: "top",
            maxLines: 1,
            bold: true,
            upper: true,
            x: -fw / 2 + PAD,
            y: fh / 2 - LIP * 0.28,
            w,
            h: LIP * 0.2,
          },
        );
      kids.push({
        kind: "group",
        cx: 0,
        cy: -fh / 2 - tapeH * 0.1,
        angle: hashUnit(p.key, 3) * 9,
        items: [
          {
            kind: "rect",
            x: -tapeW / 2,
            y: -tapeH / 2,
            w: tapeW,
            h: tapeH,
            fill: it.i % 2 ? "rgba(226,118,92,.6)" : "rgba(246,226,170,.82)",
          },
        ],
      });
      items.push({ kind: "group", cx: x + fw / 2, cy: y + fh / 2 + dy, angle: tilt, items: kids });
      x += fw + gap;
    });
    y += row.h / U + PAD + LIP + rowGap;
  }
  return { w: W, h: H, items };
}

/* ── Mosaico: masonry columns, photos at natural height, caption card under each ── */
export function mosaico(photos: PrintPhoto[], o: PrintOptions, W: number, H: number): Sheet {
  const f = FRAMES[o.frame];
  const short = Math.min(W, H);
  const { items, area } = page(o, W, H, [{ kind: "rect", x: 0, y: 0, w: W, h: H, fill: f.bg }], f.ink);
  const n = photos.length;
  const landscape = W > H;
  const cols = n <= 2 ? n : n === 4 ? 2 : landscape ? (n >= 7 ? 4 : 3) : n >= 7 ? 3 : 2;
  const gap = short * 0.03;
  const cap = o.phrases ? clamp(short * 0.12, 7, 28) : clamp(short * 0.055, 4, 12);

  const place = (cw: number) => {
    const heights = Array(cols).fill(0) as number[];
    const at = photos.map((p) => {
      const c = heights.indexOf(Math.min(...heights));
      const y = heights[c];
      const ph = cw / p.ratio;
      heights[c] += ph + cap + gap;
      return { c, y, ph };
    });
    return { at, height: Math.max(...heights) - gap };
  };
  // Widest columns that still fit the sheet.
  let lo = 5;
  let hi = (area.w - gap * (cols - 1)) / cols;
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    if (place(mid).height <= area.h) lo = mid;
    else hi = mid;
  }
  const cw = lo;
  const { at, height } = place(cw);
  const gw = cw * cols + gap * (cols - 1);
  const x0 = area.x + (area.w - gw) / 2;
  const y0 = area.y + (area.h - height) / 2;
  const card = f.bg === "#FFFFFF" ? "#FBF8F5" : "#FFFFFF";
  photos.forEach((p, i) => {
    const { c, y, ph } = at[i];
    const x = x0 + c * (cw + gap);
    const b = { x, y: y0 + y, w: cw, h: ph };
    items.push({ kind: "rect", x, y: b.y, w: cw, h: ph + cap, fill: card });
    items.push({ kind: "photo", ...b, src: p.src, key: p.key, fill: PLACEHOLDER[i % PLACEHOLDER.length] });
    tag(items, p.area, b.x + short * 0.02, b.y + short * 0.02, short);
    inset(items, p, o, b);
    caption(items, p, o, x + cw * 0.05, b.y + ph, cw * 0.9, cap);
  });
  return { w: W, h: H, items };
}

/* ── Mi diseño: the board's free collage, exactly where its owner put each photo ───── */
export function libre(photos: PrintPhoto[], o: PrintOptions, W: number, H: number): Sheet {
  const d = resolveDesign(
    photos.map((p) => p.key),
    photos.map((p) => p.ratio),
    o.design,
  );
  const bg = DESIGN_BGS[d.bg];
  const back: Item[] =
    d.bg === "corcho" ? [{ kind: "cork", x: 0, y: 0, w: W, h: H, fill: CORK }] : [{ kind: "rect", x: 0, y: 0, w: W, h: H, fill: bg.color }];
  const short = Math.min(W, H);
  let items: Item[];
  let area: Area;
  if (o.header) ({ items, area } = page(o, W, H, back, bg.ink));
  else {
    items = back;
    const m = short * 0.025;
    area = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  }
  // The design's canvas, as large as fits (same proportions as on screen).
  const cw = Math.min(area.w, area.h * d.aspect);
  const ch = cw / d.aspect;
  const x0 = area.x + (area.w - cw) / 2;
  const y0 = area.y + (area.h - ch) / 2;
  const index = new Map(photos.map((p, i) => [p.key, i]));
  for (const it of [...d.items].sort((a, b) => a.z - b.z)) {
    const i = index.get(it.id);
    if (i === undefined) continue;
    const p = photos[i];
    const tw = it.w * cw;
    const b = tileBox(tw, p.ratio, d);
    const polaroid = d.frame === "polaroid";
    const left = -tw / 2;
    const top = -b.h / 2;
    const kids: Item[] = [];
    if (polaroid) kids.push({ kind: "rect", x: left, y: top, w: tw, h: b.h, fill: "#FFFFFF", shadow: true });
    else kids.push({ kind: "rect", x: left, y: top, w: tw, h: b.h, fill: PLACEHOLDER[i % PLACEHOLDER.length], shadow: true });
    const photo = { x: left + b.pad, y: top + b.pad, w: b.imgW, h: b.imgH };
    kids.push({ kind: "photo", ...photo, src: p.src, key: p.key, fill: PLACEHOLDER[i % PLACEHOLDER.length] });
    inset(kids, p, o, photo);
    const caption = p.affirmation || p.title;
    if (d.captions && caption) {
      if (polaroid)
        kids.push({
          kind: "text",
          text: caption,
          font: "hand",
          size: b.lip * 0.36,
          color: INK,
          align: "center",
          valign: "middle",
          maxLines: 2,
          x: left + b.pad * 1.5,
          y: top + b.pad + b.imgH + b.lip * 0.06,
          w: b.imgW - b.pad,
          h: b.lip * 0.84,
        });
      else
        kids.push({
          kind: "text",
          text: caption,
          font: "hand",
          size: tw * 0.065,
          color: "#FFFFFF",
          align: "center",
          valign: "bottom",
          maxLines: 1,
          x: left + tw * 0.05,
          y: top + b.h * 0.7,
          w: tw * 0.9,
          h: b.h * 0.26,
        });
    }
    if (polaroid) {
      const tapeW = tw * 0.34;
      const tapeH = tw * 0.09;
      kids.push({
        kind: "group",
        cx: 0,
        cy: top + tapeH * 0.05,
        angle: hashUnit(it.id, 3) * 8,
        items: [{ kind: "rect", x: -tapeW / 2, y: -tapeH / 2, w: tapeW, h: tapeH, fill: i % 2 ? "rgba(226,118,92,.6)" : "rgba(246,226,170,.82)" }],
      });
    }
    items.push({ kind: "group", cx: x0 + it.x * cw, cy: y0 + it.y * ch, angle: it.r, items: kids });
  }
  return { w: W, h: H, items };
}
