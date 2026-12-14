import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { EventRow } from "@/lib/events";

/** One event by its link slug (deduped per request: metadata + page share it). */
export const getEventBySlug = cache(async (slug: string): Promise<EventRow | null> => {
  const supabase = await createClient();
  const { data } = await supabase.from("events").select("*").eq("slug", slug).maybeSingle();
  return data;
});
