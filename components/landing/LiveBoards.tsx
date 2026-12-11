"use client";
// Landing preview of the room's boards (Galería): latest heads as Pinterest-style
// cards, updated live via Realtime. Self-contained so the wall can evolve freely.
import Link from "next/link";
import { sized } from "@/lib/img";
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

const LIMIT = 6;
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
          .select("id, display_name, head_version_id, created_at")
          .not("head_version_id", "is", null)
          .order("created_at", { ascending: false })
          .limit(40),
        supabase.from("boards").select("id", { count: "exact", head: true }),
        supabase.from("board_versions").select("id", { count: "exact", head: true }),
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
    <section aria-label="Tableros de la sala" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Así sueña Santiago</h2>
          <p className="mt-0.5 flex items-center gap-2 text-sm text-ink-muted">
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              En vivo
            </span>
            {counts.boards} sueños · {counts.versions} iteraciones
          </p>
        </div>
        <Link href="/wall" className="shrink-0 text-sm font-medium text-ink hover:text-accent">
          Ver el muro →
        </Link>
      </div>

      {cards === null ? (
        <div className="columns-2 gap-3">
          {HEIGHTS.slice(0, 4).map((h, i) => (
            <div key={i} className={`mb-3 break-inside-avoid animate-pulse rounded-card bg-chip ${h}`} />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <p className="rounded-card border-2 border-dashed border-line p-6 text-center text-sm text-ink-muted">
          Todavía no hay tableros. Sé la primera persona en soñar 2027.
        </p>
      ) : (
        <ul className="columns-2 gap-3">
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
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sized(src, 480)}
                      alt=""
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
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
