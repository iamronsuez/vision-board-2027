"use client";
// Landing preview of the room's boards: latest heads, updated live via Realtime.
import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { MiniMosaic } from "@/components/wall/mini-mosaic";
import {
  BOARD_COLUMNS,
  VERSION_COLUMNS,
  ideasOf,
  tickerText,
  type BoardRow,
  type VersionRow,
} from "@/components/wall/data";

type Card = { board: BoardRow; head: VersionRow | null };

const LIMIT = 6;

export function LiveBoards() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [counts, setCounts] = useState({ boards: 0, versions: 0 });

  useEffect(() => {
    const supabase = createClient();
    let alive = true;

    async function load() {
      const [{ data: boards }, b, v] = await Promise.all([
        supabase
          .from("boards")
          .select(BOARD_COLUMNS)
          .not("head_version_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(40),
        supabase.from("boards").select("id", { count: "exact", head: true }),
        supabase.from("board_versions").select("id", { count: "exact", head: true }),
      ]);
      const headIds = (boards ?? []).map((x) => x.head_version_id!).filter(Boolean);
      const { data: heads } = headIds.length
        ? await supabase.from("board_versions").select(VERSION_COLUMNS).in("id", headIds)
        : { data: [] as VersionRow[] };
      if (!alive) return;
      const byId = new Map((heads ?? []).map((h) => [h.id, h as VersionRow]));
      const next = (boards ?? [])
        .map((board) => ({ board, head: byId.get(board.head_version_id!) ?? null }))
        .filter((c) => c.head && ideasOf(c.head).length > 0)
        .sort((a, z) => (z.head!.created_at > a.head!.created_at ? 1 : -1))
        .slice(0, LIMIT);
      setCards(next);
      setCounts({ boards: b.count ?? 0, versions: v.count ?? 0 });
    }

    load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 400);
    };
    const channel = supabase
      .channel("landing-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "boards" }, refresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "board_versions" }, refresh)
      .subscribe();

    return () => {
      alive = false;
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <section aria-label="Tableros de la sala" className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl leading-tight">Así sueña Santiago</h2>
          <p className="text-sm text-ink-muted">
            <span className="mr-2 inline-flex items-center gap-1.5 rounded-pill bg-cordillera-soft px-2 py-0.5 text-xs font-medium text-cordillera">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cordillera" />
              en vivo
            </span>
            {counts.boards} sueños · {counts.versions} iteraciones
          </p>
        </div>
        <Link href="/wall" className="shrink-0 text-sm font-medium text-cordillera">
          Ver el muro →
        </Link>
      </div>

      {cards === null ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="aspect-[4/3] animate-pulse rounded-vb-md bg-line" />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <p className="rounded-vb-md border border-dashed border-line p-6 text-center text-ink-muted">
          Todavía no hay tableros. Sé la primera persona en soñar 2027.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {cards.map(({ board, head }) => {
            const ideas = ideasOf(head);
            return (
              <li key={board.id}>
                <Link
                  href={`/board/${board.id}`}
                  className="group block overflow-hidden rounded-vb-md bg-surface-raised shadow-card transition-transform hover:-translate-y-0.5"
                >
                  <MiniMosaic ideas={ideas} className="aspect-[4/3]" />
                  <div className="p-3">
                    <p className="line-clamp-2 font-display text-[15px] leading-snug">
                      {ideas[0]?.affirmation}
                    </p>
                    <p className="mt-1 truncate text-xs text-ink-muted">
                      {head ? tickerText(board.display_name, head) : board.display_name}
                      {head ? ` · v${head.n}` : ""}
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
