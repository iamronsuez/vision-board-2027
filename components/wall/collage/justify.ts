// Justified-rows layout that keeps every image at its native aspect ratio (no cropping)
// and fits the whole set inside a W×H box. Order is preserved; we try every way to split
// the sequence into rows (n is small) and keep the one that shows the most image area.

export type Placed = { i: number; w: number; h: number };
export type Row = { items: Placed[]; h: number };

export type JustifyOpts = {
  gap: number; // horizontal gap between items
  rowGap: number;
  padX: number; // per-item horizontal frame (each side), e.g. polaroid border
  extraY: number; // per-row fixed height outside the image: caption, frame top/bottom
  maxRowH?: number; // never make a row taller than this (avoids a lone image blowing up)
};

export function justify(ratios: number[], W: number, H: number, o: JustifyOpts): Row[] {
  const n = ratios.length;
  if (n === 0 || W <= 0) return [];
  let best: { score: number; rows: Row[] } | null = null;
  // Cap the brute force; beyond 12 items try rows of 3 to 7.
  const masks = n <= 12 ? 1 << (n - 1) : 0;
  const candidates: number[][][] = [];
  if (masks) {
    for (let m = 0; m < masks; m++) {
      const groups: number[][] = [[0]];
      for (let i = 1; i < n; i++) {
        if (m & (1 << (i - 1))) groups.push([i]);
        else groups[groups.length - 1].push(i);
      }
      candidates.push(groups);
    }
  } else {
    // Many items: try a few fixed row lengths and keep the best.
    for (let per = 3; per <= 7; per++) {
      const groups: number[][] = [];
      for (let i = 0; i < n; i += per) groups.push(Array.from({ length: Math.min(per, n - i) }, (_, k) => i + k));
      candidates.push(groups);
    }
  }

  for (const groups of candidates) {
    const k = groups.length;
    const heights = groups.map((g) => {
      const R = g.reduce((a, i) => a + ratios[i], 0);
      return (W - o.gap * (g.length - 1) - 2 * o.padX * g.length) / R;
    });
    if (heights.some((h) => h <= 0)) continue;
    const fixed = k * o.extraY + (k - 1) * o.rowGap;
    const avail = H - fixed;
    if (avail < 60) continue;
    const sum = heights.reduce((a, h) => a + h, 0);
    let s = Math.min(1, avail / sum);
    if (o.maxRowH) s = Math.min(s, o.maxRowH / Math.max(...heights));
    // Image area shown = Σ ratio·h² ; prefer it, lightly penalise very uneven rows.
    let area = 0;
    groups.forEach((g, j) => {
      const h = heights[j] * s;
      for (const i of g) area += ratios[i] * h * h;
    });
    const hs = heights.map((h) => h * s);
    const uneven = Math.max(...hs) / Math.min(...hs);
    const score = area / Math.max(1, uneven * 0.35 + 0.65);
    if (!best || score > best.score) {
      best = {
        score,
        rows: groups.map((g, j) => {
          const h = Math.floor(heights[j] * s);
          return { h, items: g.map((i) => ({ i, h, w: Math.floor(ratios[i] * h) })) };
        }),
      };
    }
  }
  return best?.rows ?? [];
}

/** Deterministic pseudo-random in [-1, 1] from a string (stable tilt/jitter per idea). */
export function hashUnit(s: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 2001) / 1000 - 1;
}
