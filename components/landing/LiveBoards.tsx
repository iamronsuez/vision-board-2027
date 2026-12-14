"use client";
// Latest shared boards (Galería): heads as Pinterest-style cards, updated live via Realtime.
// Only boards inside an event are shared; pass `eventId` to show a single event.
// Self-contained so the wall can evolve freely.
import { VImage } from "@/components/ui/v-image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Idea, Layout } from "@/lib/board";
import type { Database } from "@/types/database";

type BoardRow = Pick<Database["public"]["Tables"]["boards"]["Row"], "id" | "display_name" | "head_version_id" | "created_at">;
type VersionRow = Pick<
  Database["public"]["Tables"]["board_versions"]["Row"],
  "id" | "board_id" | "n" | "op" | "label" | "layout" | "created_at"
>;
type Card = { board: BoardRow; head: VersionRow };

const HEIGHTS = ["h-[260px]", "h-[200px]", "h-[230px]", "h-[210px]", "h-[250px]", "h-[220px]"];

function ideasOf(v: VersionRow | null | undefined): Idea[] {
  const layout = v?.layout as unknown as Layout | null;
  return Array.isArray(layout?.ideas) ? layout!.ideas : [];
}

function label(v: VersionRow): string {
  const l = v.label?.trim() ?? "";
  if (v.op === "create") return "creó su tablero";
  if (v.op === "nova") return l ? `Nova: ${l.replace(/^Nova:\s*/i, "")}` : "conversó con Nova";
  return l || "iteró su tablero";
}

export function LiveBoards({
  eventId,
  title = "Así se sueña 2027",
  wallHref = null,
  limit = 6,
  columns = 2,
  empty = "Todavía no hay tableros compartidos.",
}: {
  eventId?: string;
  title?: string;
  wallHref?: string | null;
  limit?: number;
  columns?: 2 | 3 | 4;
  empty?: string;
}) {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const supabase = createClient();
    let alive = true;

    async function load() {
      // Shared = in an event (RLS also returns your own private boards, which don't belong here).
      let list = supabase
        .from("boards")
        .select("id, display_name, head_version_id, created_at")
        .not("head_version_id", "is", null);
      let count = supabase.from("boards").select("id", { count: "exact", head: true });
      if (eventId) {
        list = list.eq("event_id", eventId);
        count = count.eq("event_id", eventId);
      } else {
        list = list.not("event_id", "is", null);
        count = count.not("event_id", "is", null);
      }
      const [{ data: boards }, b] = await Promise.all([
        list.order("created_at", { ascending: false }).limit(Math.max(40, limit * 3)),
        count,
      ]);
      const headIds = (boards ?? []).map((x) => x.head_version_id!).filter(Boolean);
      const { data: heads } = headIds.length
        ? await supabase
            .from("board_versions")
            .select("id, board_id, n, op, label, layout, created_at")
            .in("id", headIds)
        : { data: [] as VersionRow[] };
      if (!alive) return;
      const byId = new Map((heads ?? []).map((h) => [h.id, h as VersionRow]));
      const next = (boards ?? [])
        .map((board) => ({ board, head: byId.get(board.head_version_id!) }))
        .filter((c): c is Card => !!c.head && ideasOf(c.head).some((i) => i.image?.url || i.photo?.url))
        .sort((a, z) => (z.head.created_at > a.head.created_at ? 1 : -1))
        .slice(0, limit);
      setCards(next);
      setTotal(b.count ?? 0);
    }

    load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    const channel = supabase
      .channel(`live-boards:${eventId ?? "all"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "boards", ...(eventId ? { filter: `event_id=eq.${eventId}` } : {}) },
        refresh,
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "board_versions" }, refresh)
      .subscribe();

    return () => {
      alive = false;
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [eventId, limit]);

  const cols = { 2: "columns-2", 3: "columns-2 md:columns-3", 4: "columns-2 md:columns-3 lg:columns-4" }[columns];

  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">{title}</h2>
          <p className="mt-0.5 flex items-center gap-2 text-sm text-ink-muted">
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              En vivo
            </span>
            {total} {total === 1 ? "tablero" : "tableros"}
          </p>
        </div>
        {wallHref && (
          <Link href={wallHref} className="shrink-0 text-sm font-medium text-ink hover:text-accent">
            Ver el muro →
          </Link>
        )}
      </div>

      {cards === null ? (
        <div className={`${cols} gap-3`}>
          {HEIGHTS.slice(0, 4).map((h, i) => (
            <div key={i} className={`mb-3 break-inside-avoid animate-pulse rounded-card bg-chip ${h}`} />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <p className="rounded-card border-2 border-dashed border-line p-6 text-center text-sm text-ink-muted">
          {empty}
        </p>
      ) : (
        <ul className={`${cols} gap-3`}>
          {cards.map(({ board, head }, i) => {
            const ideas = ideasOf(head);
            const hero = ideas.find((x) => x.image?.url || x.photo?.url) ?? ideas[0];
            const src = hero?.image?.url ?? hero?.photo?.url ?? null;
            return (
              <li key={board.id} className="mb-3 break-inside-avoid">
                <Link
                  href={`/board/${board.id}`}
                  className={`group relative block overflow-hidden rounded-card bg-chip ${HEIGHTS[i % HEIGHTS.length]}`}
                >
                  {src && (
                    <VImage
                      src={src}
                      alt=""
                      sizes="(max-width: 768px) 50vw, 200px"
                      eager={i < 4}
                      className="transition-[transform,opacity] duration-500 group-hover:scale-[1.03]"
                    />
                  )}
                  <span className="absolute left-2.5 top-2.5 rounded-pill bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#221A14]">
                    {ideas.length} ideas · v{head.n}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-black/60 px-3 pb-3 pt-8 text-white">
                    <p className="line-clamp-2 text-[14px] font-semibold leading-[1.25]">{hero?.affirmation}</p>
                    <p className="mt-0.5 truncate text-[11px] font-medium opacity-85">
                      {board.display_name} · {label(head)}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
