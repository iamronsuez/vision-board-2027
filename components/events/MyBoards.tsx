"use client";
// The visitor's own boards (private or shared in an event) and the events they organize.
import Link from "next/link";
import { useEffect, useState } from "react";
import { VImage } from "@/components/ui/v-image";
import { createClient } from "@/lib/supabase/client";
import { signInWithGoogle } from "@/lib/auth";
import { useUser } from "@/lib/use-user";
import { eventPath, eventWallPath, type EventRow } from "@/lib/events";
import type { Layout } from "@/lib/board";

type MyBoard = {
  id: string;
  display_name: string;
  title: string;
  created_at: string;
  head_version_id: string | null;
  events: { slug: string; name: string } | null;
};

function heroOf(layout: unknown): { src: string | null; count: number } {
  const ideas = (layout as Layout | null)?.ideas ?? [];
  const hero = ideas.find((i) => i.image?.url || i.photo?.url);
  return { src: hero?.image?.url ?? hero?.photo?.url ?? null, count: ideas.length };
}

export function MyBoards({ compact = false }: { compact?: boolean }) {
  const { user, ready, isGoogle } = useUser();
  const [boards, setBoards] = useState<MyBoard[] | null>(null);
  const [heads, setHeads] = useState<Map<string, unknown>>(new Map());
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!ready) return;
    if (!userId) {
      setBoards([]);
      setEvents([]);
      return;
    }
    const supabase = createClient();
    let alive = true;
    (async () => {
      const [b, e] = await Promise.all([
        supabase
          .from("boards")
          .select("id, display_name, title, created_at, head_version_id, events(slug, name)")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(compact ? 4 : 60),
        supabase.from("events").select("*").eq("owner_id", userId).order("created_at", { ascending: false }),
      ]);
      const rows = (b.data ?? []) as MyBoard[];
      const ids = rows.map((r) => r.head_version_id).filter((x): x is string => !!x);
      const v = ids.length
        ? await supabase.from("board_versions").select("id, layout").in("id", ids)
        : { data: [] as { id: string; layout: unknown }[] };
      if (!alive) return;
      setHeads(new Map((v.data ?? []).map((r) => [r.id, r.layout])));
      setBoards(rows);
      setEvents(e.data ?? []);
    })();
    return () => {
      alive = false;
    };
  }, [ready, userId, compact]);

  if (!ready || boards === null) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[180px] animate-pulse rounded-card bg-chip" />
        ))}
      </div>
    );
  }

  // On the landing, say nothing to someone who has nothing yet.
  if (compact && boards.length === 0 && !events?.length) return null;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Mis tableros</h2>
          {compact ? (
            <Link href="/mis-tableros" className="text-sm font-medium text-ink hover:text-accent">
              Ver todos →
            </Link>
          ) : (
            <Link href="/crear" className="text-sm font-medium text-ink hover:text-accent">
              + Nuevo tablero
            </Link>
          )}
        </div>
        {boards.length === 0 ? (
          <div className="rounded-card border-2 border-dashed border-line p-6 text-center">
            <p className="text-ink-muted">Aún no tienes tableros.</p>
            <Link
              href="/crear"
              className="mt-3 inline-flex h-11 items-center rounded-pill bg-accent px-5 font-semibold text-accent-on"
            >
              Crear mi tablero
            </Link>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {boards.map((b) => {
              const { src, count } = heroOf(b.head_version_id ? heads.get(b.head_version_id) : null);
              return (
                <li key={b.id}>
                  <Link href={`/board/${b.id}`} className="group block">
                    <div className="relative h-[180px] overflow-hidden rounded-card bg-chip">
                      {src && (
                        <VImage
                          src={src}
                          alt=""
                          sizes="(max-width: 768px) 50vw, 280px"
                          className="transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      )}
                      <span className="absolute left-2.5 top-2.5 max-w-[calc(100%-20px)] truncate rounded-pill bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-[#221A14]">
                        {b.events ? b.events.name : "🔒 Privado"}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-semibold">{b.title}</p>
                    <p className="truncate text-xs text-ink-muted">
                      {b.display_name} · {count} {count === 1 ? "idea" : "ideas"}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {!isGoogle && boards.length > 0 && (
          <p className="text-sm text-ink-muted">
            Estos tableros viven en este navegador.{" "}
            <button type="button" onClick={() => void signInWithGoogle()} className="font-medium text-ink underline">
              Entra con Google
            </button>{" "}
            para no perderlos y verlos en cualquier dispositivo.
          </p>
        )}
      </section>

      {isGoogle && (
        <section className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.05em] text-ink-muted">Mis eventos</h2>
            <Link href="/eventos/nuevo" className="text-sm font-medium text-ink hover:text-accent">
              + Nuevo evento
            </Link>
          </div>
          {!events?.length ? (
            <p className="rounded-card border-2 border-dashed border-line p-6 text-center text-ink-muted">
              Crea un evento para que tu equipo, tu curso o tu familia sueñe 2027 en un mismo muro.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-line rounded-card bg-surface-soft">
              {events.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                  <Link href={eventPath(e.slug)} className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.name}</p>
                    {e.description && <p className="truncate text-sm text-ink-muted">{e.description}</p>}
                  </Link>
                  <Link
                    href={eventWallPath(e.slug)}
                    className="shrink-0 rounded-pill bg-chip px-3 py-1.5 text-sm font-semibold hover:bg-accent-soft hover:text-accent"
                  >
                    Muro
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
