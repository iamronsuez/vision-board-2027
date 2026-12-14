// Deno mirror of lib/board.ts (docs/vision-board-spec.md §3, §6). Keep both in sync.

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
  /** Link to the photo page (Unsplash links.html / Openverse foreign_landing_url), with utm params. */
  source_url?: string | null;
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
};

/** A photo of the owner's own (family, places, themselves) placed in the collage between the
 * ideas. Not an idea: it doesn't count toward MAX_IDEAS and ops on ideas never touch it. */
export type Snap = { snap_id: string; url: string; caption: string };

/** Own photos per board, on top of the ideas. */
export const MAX_SNAPS = 12;

/** Free collage ("Mi diseño"): where the owner put each tile. id = idea_id or "snap:<snap_id>";
 * x, y = tile centre as a fraction of the canvas width/height; w = tile width as a fraction of
 * the canvas width (height follows the image); r = degrees; z = stacking order. */
export type DesignItem = { id: string; x: number; y: number; w: number; r: number; z: number };
export type DesignBg = "corcho" | "crema" | "blanco" | "pizarra";
export type Design = {
  aspect: number; // canvas width / height
  bg: DesignBg;
  frame: "polaroid" | "foto";
  captions: boolean;
  /** Tiles without an entry are placed automatically. */
  items: DesignItem[];
};

export type Layout = { ideas: Idea[]; snaps?: Snap[]; design?: Design };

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

/** set_head, snap and design change the board without creating a version. */
export type IterateOp = VersionOp | "set_head" | "snap" | "design";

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

/** English hint per area, used for fallback image prompts / photo queries. */
export const AREA_EN: Record<string, string> = {
  Salud: "health and wellbeing",
  Viajes: "travel and adventure",
  Carrera: "career and work",
  "Amor y familia": "love and family",
  Aprendizaje: "learning and growth",
  Hogar: "home",
  Creatividad: "creativity and art",
  Finanzas: "financial freedom",
};

/** Compose the FLUX prompt for an idea (spec §6 step 5). */
export function composePrompt(image: IdeaImage, suffix?: string): string {
  const styles = image.style.map((s) => MODIFIERS[s] ?? s).filter(Boolean);
  const parts = [image.prompt.trim().replace(/\.$/, "")];
  if (styles.length) parts.push(`Style: ${styles.join(", ")}`);
  if (suffix) parts.push(suffix);
  parts.push("No text, no letters, no logos");
  return parts.join(". ") + ".";
}
