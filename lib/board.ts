// Shared Vision Board types + constants (docs/vision-board-spec.md §3, §6).
// Mirrored for Deno in supabase/functions/_shared/types.ts — keep both in sync.

export const AREAS = [
  "Salud",
  "Viajes",
  "Carrera",
  "Amor y familia",
  "Aprendizaje",
  "Hogar",
  "Creatividad",
  "Finanzas",
] as const;
export type Area = (typeof AREAS)[number];

/** Ideas per board (1 to MAX_IDEAS). */
export const MAX_IDEAS = 12;

/** Spanish chip label → English prompt suffix (whitelist). */
export const MODIFIERS: Record<string, string> = {
  "más cálido": "warm golden tones",
  acuarela: "watercolor painting",
  cinematográfico: "cinematic lighting, film still",
  minimalista: "minimalist, clean composition",
  vibrante: "vibrant saturated colors",
  nocturno: "night scene, city lights",
};
export type Modifier = keyof typeof MODIFIERS;

export type IdeaImage = {
  url: string | null;
  prompt: string;
  style: string[];
  /** true when url is a photo the owner uploaded (not FLUX). */
  uploaded?: boolean;
  /** Owner photo used as the reference when generating ("ponerme en la imagen"). */
  ref?: string | null;
};

export type IdeaPhoto = {
  url: string | null;
  query: string;
  page: number;
  credit: string | null;
  credit_url: string | null;
  source: "unsplash" | "pexels" | "wikimedia" | "openverse" | "flux" | "upload" | null;
  license?: string | null;
};

export type Idea = {
  idea_id: string;
  area: string;
  title: string;
  affirmation: string;
  image: IdeaImage;
  photo: IdeaPhoto;
  locked: boolean;
  changed: boolean;
  /** Display-only: an owner photo (Snap) shown as a collage tile. Never stored. */
  snap?: boolean;
  /** Display-only: marked achieved by a check-in. Never stored. */
  done?: boolean;
};

/** A photo of the owner's own (family, places, themselves) placed in the collage between the
 * ideas. Not an idea: it doesn't count toward MAX_IDEAS and ops on ideas never touch it. */
export type Snap = { snap_id: string; url: string; caption: string };

/** Own photos per board, on top of the ideas. */
export const MAX_SNAPS = 12;

/** A progress note during the year ("Marzo: corrí mi primera 10K"), optionally about one
 * idea, optionally marking it achieved, optionally with a photo. Board-level, like Snap. */
export type Checkin = {
  checkin_id: string;
  /** "2027-03" */
  month: string;
  text: string;
  photo: string | null;
  idea_id: string | null;
  done: boolean;
  created_at: string;
};

export const MAX_CHECKINS = 60;

export type Layout = { ideas: Idea[]; snaps?: Snap[]; checkins?: Checkin[] };

export type VersionOp =
  | "create"
  | "regenerate"
  | "swap_photo"
  | "edit_affirmation"
  | "lock"
  | "restyle"
  | "add_idea"
  | "remove_idea"
  | "nova"
  | "upload";

/** set_head, snap and checkin change the board without creating a version. */
export type IterateOp = VersionOp | "set_head" | "snap" | "checkin";

/** Idea seed produced by Nova (coach) or the manual form. */
export type IdeaSeed = {
  area: string;
  title: string;
  affirmation: string;
  prompt: string;
  query: string;
};

export type IterateRequest = {
  board_id: string;
  from_version_id?: string | null;
  op: IterateOp;
  idea_ids?: string[];
  args?: Record<string, unknown>;
};

export type CoachReply = {
  reply: string;
  ready: boolean;
  ideas: IdeaSeed[];
};

/** A Snap as a collage tile: no area/title, its caption in the handwritten line. */
export function snapTile(s: Snap): Idea {
  return {
    idea_id: `snap:${s.snap_id}`,
    area: "",
    title: "",
    affirmation: s.caption,
    image: { url: s.url, prompt: "", style: [], uploaded: true },
    photo: { url: null, query: "", page: 0, credit: null, credit_url: null, source: "upload" },
    locked: true,
    changed: false,
    snap: true,
  };
}

/** Ideas on the board that a check-in marked as achieved. */
export function achievedIds(checkins: Checkin[] | undefined, ideas: Idea[]): Set<string> {
  const on = new Set(ideas.map((i) => i.idea_id));
  return new Set((checkins ?? []).filter((c) => c.done && c.idea_id && on.has(c.idea_id)).map((c) => c.idea_id!));
}

/** Ideas (achieved ones flagged `done`) with the owner's photos spread evenly between them,
 * for collages and print. */
export function collageTiles(layout: Layout | null | undefined): Idea[] {
  const raw = Array.isArray(layout?.ideas) ? layout.ideas : [];
  const achieved = achievedIds(layout?.checkins, raw);
  const ideas = achieved.size ? raw.map((i) => (achieved.has(i.idea_id) ? { ...i, done: true } : i)) : raw;
  const snaps = Array.isArray(layout?.snaps) ? layout.snaps : [];
  if (!snaps.length) return ideas;
  const out: Idea[] = [];
  const total = ideas.length + snaps.length;
  let si = 0;
  let ii = 0;
  for (let k = 0; k < total; k++) {
    // Place snap j at about (j + 0.5) / snaps.length of the way through.
    const due = si < snaps.length && (ii >= ideas.length || (k + 0.5) / total >= (si + 0.5) / snaps.length);
    out.push(due ? snapTile(snaps[si++]) : ideas[ii++]);
  }
  return out;
}
