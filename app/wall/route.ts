import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_EVENT_SLUG, eventWallPath } from "@/lib/events";

/**
 * The room wall is now one event's wall. Old links (/wall, /wall?board=<id> from the board
 * and print pages) land on the wall of that board's event, else the Builder Day room.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const board = url.searchParams.get("board");
  let slug = DEFAULT_EVENT_SLUG;
  if (board && /^[0-9a-f-]{36}$/i.test(board)) {
    const supabase = await createClient();
    const { data } = await supabase.from("boards").select("events(slug)").eq("id", board).maybeSingle();
    slug = data?.events?.slug ?? slug;
  }
  const to = new URL(eventWallPath(slug), url.origin);
  if (board) to.searchParams.set("board", board);
  return NextResponse.redirect(to);
}
