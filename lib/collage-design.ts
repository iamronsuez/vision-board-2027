// Free collage ("Mi diseño"): geometry shared by the board editor, the wall and the print.
// Units are whatever the caller uses (px on screen, mm on paper): everything is a fraction of
// the canvas.
import type { Design, DesignBg, DesignItem } from "./board";
import { hashUnit, justify } from "@/components/wall/collage/justify";

export const DESIGN_BGS: Record<DesignBg, { label: string; color: string; ink: string }> = {
  corcho: { label: "Corcho", color: "#C9A27E", ink: "#2A1E16" },
  crema: { label: "Crema", color: "#F6EEE3", ink: "#2A1E16" },
  blanco: { label: "Blanco", color: "#FFFFFF", ink: "#2A1E16" },
  pizarra: { label: "Pizarra", color: "#2A2622", ink: "#F7F1EA" },
};
export const DESIGN_ASPECTS = [
  { value: 1.5, label: "Horizontal" },
  { value: 1, label: "Cuadrado" },
  { value: 2 / 3, label: "Vertical" },
];
export const DEFAULT_DESIGN: Omit<Design, "items"> = { aspect: 1.5, bg: "corcho", frame: "polaroid", captions: true };

/** Tile parts for an outer width `w` (same unit as the result). */
export function tileBox(w: number, ratio: number, d: Pick<Design, "frame" | "captions">) {
  if (d.frame === "foto") return { pad: 0, lip: 0, imgW: w, imgH: w / ratio, h: w / ratio };
  const pad = w * 0.045;
  const lip = d.captions ? w * 0.2 : pad * 2.2;
  const imgW = w - 2 * pad;
  const imgH = imgW / ratio;
  return { pad, lip, imgW, imgH, h: pad + imgH + lip };
}

/** A tidy starting arrangement: justified rows, slightly overlapping and tilted. */
export function autoItems(ids: string[], ratios: number[], d: Omit<Design, "items">): DesignItem[] {
  const n = ids.length;
  if (!n) return [];
  const W = 1000;
  const H = W / d.aspect;
  const outer = ratios.map((r) => 1 / tileBox(1, r || 4 / 3, d).h); // outer width / height
  const rows = justify(outer, W * 0.9, H * 0.88, {
    gap: W * 0.02,
    rowGap: H * 0.035,
    padX: 0,
    extraY: 0,
    maxRowH: H * (n <= 2 ? 0.8 : 0.62),
  });
  const total = rows.reduce((a, r) => a + r.h, 0) + H * 0.035 * (rows.length - 1);
  let y = (H - total) / 2;
  const out: DesignItem[] = [];
  for (const row of rows) {
    const rw = row.items.reduce((a, it) => a + it.w, 0) + W * 0.02 * (row.items.length - 1);
    let x = (W - rw) / 2;
    for (const it of row.items) {
      const id = ids[it.i];
      out[it.i] = {
        id,
        x: (x + it.w / 2) / W + hashUnit(id, 11) * 0.008,
        y: (y + row.h / 2) / H + hashUnit(id, 13) * 0.012,
        w: (it.w / W) * 1.05,
        r: Math.round(hashUnit(id) * 40) / 10,
        z: it.i,
      };
      x += it.w + W * 0.02;
    }
    y += row.h + H * 0.035;
  }
  return out;
}

/** Every tile's placement: the saved one, or its slot in the automatic arrangement. */
export function resolveDesign(ids: string[], ratios: number[], saved: Design | null | undefined): Design {
  const base = { ...DEFAULT_DESIGN, ...(saved ? { aspect: saved.aspect, bg: saved.bg, frame: saved.frame, captions: saved.captions } : {}) };
  const byId = new Map((saved?.items ?? []).map((it) => [it.id, it]));
  const auto = ids.some((id) => !byId.has(id)) ? autoItems(ids, ratios, base) : [];
  const maxZ = Math.max(0, ...(saved?.items ?? []).map((it) => it.z));
  return {
    ...base,
    items: ids.map((id, i) => byId.get(id) ?? { ...auto[i], z: maxZ + 1 + i }),
  };
}
