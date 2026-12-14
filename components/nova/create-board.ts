"use client";
import { createClient } from "@/lib/supabase/client";
import { ensureSession, iterate } from "@/lib/functions";
import type { IdeaSeed } from "@/lib/board";
import { LAST_BOARD_KEY } from "@/lib/auth";
import type { Json } from "@/types/database";

/**
 * Creates the board row and kicks off `iterate{op:"create"}`.
 * Returns the board id as soon as the row exists; generation continues in the
 * background and the board page follows it via Realtime.
 */
export async function createBoard(input: {
  displayName: string;
  ideas?: IdeaSeed[];
  /** "Usar de base": copy this board's current ideas and images instead of `ideas`. */
  fromBoardId?: string;
  /** Event the board is made in (shared on its wall); without one the board is private. */
  eventId?: string | null;
  transcript?: { role: "user" | "assistant"; content: string }[];
}): Promise<{ boardId: string; done: Promise<unknown> }> {
  const userId = await ensureSession();
  const supabase = createClient();
  const { data, error } = await supabase
    .from("boards")
    .insert({
      user_id: userId,
      display_name: input.displayName.trim().slice(0, 40),
      event_id: input.eventId ?? null,
      coach_transcript: (input.transcript ?? []) as unknown as NonNullable<Json>,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "No se pudo crear el tablero");
  try {
    localStorage.setItem(LAST_BOARD_KEY, data.id); // "Mi tablero" tab points here
  } catch {
    /* private mode */
  }

  const done = iterate({
    board_id: data.id,
    from_version_id: null,
    op: "create",
    idea_ids: [],
    args: input.fromBoardId ? { from_board_id: input.fromBoardId } : { ideas: input.ideas ?? [] },
  }).catch((e) => {
    console.error("iterate create failed", e);
    return null;
  });
  return { boardId: data.id, done };
}
