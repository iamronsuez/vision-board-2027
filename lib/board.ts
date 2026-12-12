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
};

export type Layout = { ideas: Idea[] };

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

export type IterateOp = VersionOp | "set_head";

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
