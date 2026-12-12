// Data helpers for the live wall (spec §8 /wall).
import { collageTiles, type Idea, type Layout } from "@/lib/board";
import type { Database } from "@/types/database";

export type BoardRow = Pick<
  Database["public"]["Tables"]["boards"]["Row"],
  "id" | "user_id" | "display_name" | "head_version_id" | "created_at"
>;
export type VersionRow = Pick<
  Database["public"]["Tables"]["board_versions"]["Row"],
  "id" | "board_id" | "parent_id" | "n" | "op" | "label" | "layout" | "status" | "created_at"
>;

export const BOARD_COLUMNS = "id, user_id, display_name, head_version_id, created_at";
export const VERSION_COLUMNS = "id, board_id, parent_id, n, op, label, layout, status, created_at";

/** Ideas + the owner's own photos, as collage tiles. */
export function tilesOf(v: VersionRow | undefined | null): Idea[] {
  return collageTiles(v?.layout as Layout | null | undefined);
}

export function ideasOf(v: VersionRow | undefined | null): Idea[] {
  const layout = v?.layout as Layout | null | undefined;
  return Array.isArray(layout?.ideas) ? layout.ideas : [];
}

/** Best image for an idea: the generated one, else the photo. */
export function ideaSrc(idea: Idea | undefined): string | null {
  return idea?.image?.url ?? idea?.photo?.url ?? null;
}

/** Head and its ancestors (oldest → newest), at most `max` versions. */
export function lineage(
  headId: string | null,
  versions: Map<string, VersionRow>,
  max = 4,
): VersionRow[] {
  const chain: VersionRow[] = [];
  let cur = headId ? versions.get(headId) : undefined;
  while (cur && chain.length < max) {
    chain.unshift(cur);
    cur = cur.parent_id ? versions.get(cur.parent_id) : undefined;
  }
  return chain;
}

/** Ticker sentence for one iteration, e.g. "Camila aplicó acuarela". */
export function tickerText(name: string, v: Pick<VersionRow, "op" | "label">): string {
  const label = v.label?.trim() ?? "";
  switch (v.op) {
    case "create":
      return `${name} creó su tablero`;
    case "nova": {
      const ask = label.replace(/^Nova:\s*/i, "");
      return ask ? `${name} le pidió a Nova "${ask}"` : `${name} conversó con Nova`;
    }
    case "restyle":
      return label ? `${name} aplicó ${label}` : `${name} cambió el estilo`;
    case "regenerate":
      return `${name} regeneró una idea`;
    case "swap_photo":
      return `${name} cambió una foto`;
    case "edit_affirmation":
      return `${name} editó una frase`;
    case "lock":
      return `${name} fijó una idea`;
    case "add_idea":
      return `${name} añadió una idea`;
    case "remove_idea":
      return `${name} quitó una idea`;
    case "upload":
      return `${name} subió una foto suya`;
    default:
      return label ? `${name}: ${label}` : `${name} iteró su tablero`;
  }
}
