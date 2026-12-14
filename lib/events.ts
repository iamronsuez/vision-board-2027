// Events: a shared wall of vision boards, joined through /e/<slug> (link or QR).
import type { Database } from "@/types/database";

export type EventRow = Database["public"]["Tables"]["events"]["Row"];

/** The Builder Day room every board made before events existed belongs to; /wall redirects here. */
export const DEFAULT_EVENT_SLUG = "builder-day-santiago";

export const eventPath = (slug: string) => `/e/${slug}`;
export const eventWallPath = (slug: string) => `/e/${slug}/muro`;
export const createInEventPath = (slug: string) => `/crear?evento=${encodeURIComponent(slug)}`;

/** "Offsite Equipo Nimbu 2027" → "offsite-equipo-nimbu-2027-x7k2" (suffix keeps slugs unique and unguessable-ish). */
export function slugify(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return base.length >= 2 ? `${base}-${suffix}` : `evento-${suffix}`;
}
