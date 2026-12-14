"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  BOARD_COLUMNS,
  VERSION_COLUMNS,
  ideasOf,
  lineage,
  tickerText,
  type BoardRow,
  type VersionRow,
} from "./data";
import { WallCard, polaroidMetrics } from "./wall-card";
import { QrPanel } from "./qr-panel";
import { BoardDetail } from "./board-detail";
import { Ticker, type TickerItem } from "./ticker";

const MAX_CARDS = 12;
const FRESH_MS = 5000;
const TICKER_MAX = 12;

const GAP_X = 30;
const GAP_Y = 34;
const MAX_CARD_W = 400;

/** Largest polaroid width (and column count) that fits n cards in a w×h box. */
function fitGrid(n: number, w: number, h: number) {
  let best = { cols: 1, width: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const byWidth = (w - (cols - 1) * GAP_X) / cols;
    const rowH = (h - (rows - 1) * GAP_Y) / rows;
    // polaroidMetrics(width).height grows monotonically with width; binary-search the fit.
    let lo = 0;
    let hi = Math.min(byWidth, MAX_CARD_W);
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (polaroidMetrics(mid).height <= rowH) lo = mid;
      else hi = mid;
    }
    const width = Math.floor(lo);
    if (width > best.width) best = { cols, width };
  }
  return best;
}

export type WallEvent = { id: string; slug: string; name: string };

/** Live projector wall of one event: every board's head, evolving in real time (spec §8 /wall). */
export function WallScreen({ event }: { event: WallEvent }) {
  const supabase = useMemo(() => createClient(), []);
  const [boards, setBoards] = useState<Map<string, BoardRow>>(new Map());
  const [versions, setVersions] = useState<Map<string, VersionRow>>(new Map());
  const [activity, setActivity] = useState<Map<string, number>>(new Map());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [iterations, setIterations] = useState(0);
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [live, setLive] = useState(false);
  // Who is looking: boards created in this browser get an "Editar" button (no sign-in here).
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setMe(data.session?.user.id ?? null));
  }, [supabase]);
  const boardsRef = useRef(boards);
  boardsRef.current = boards;
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const markFresh = useCallback((boardId: string) => {
    setActivity((m) => new Map(m).set(boardId, Date.now()));
    setFresh((s) => new Set(s).add(boardId));
    const old = timers.current.get(boardId);
    if (old) clearTimeout(old);
    timers.current.set(
      boardId,
      setTimeout(() => {
        setFresh((s) => {
          const next = new Set(s);
          next.delete(boardId);
          return next;
        });
      }, FRESH_MS),
    );
  }, []);

  const pushTicker = useCallback((v: VersionRow, name: string) => {
    setTicker((items) =>
      [{ id: v.id, text: tickerText(name, v) }, ...items.filter((i) => i.id !== v.id)].slice(0, TICKER_MAX),
    );
  }, []);

  // Initial load.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const b = await supabase
        .from("boards")
        .select(BOARD_COLUMNS)
        .eq("event_id", event.id)
        .order("created_at", { ascending: false })
        .limit(200);
      const ids = (b.data ?? []).map((row) => row.id);
      const [v, c] = ids.length
        ? await Promise.all([
            supabase
              .from("board_versions")
              .select(VERSION_COLUMNS)
              .in("board_id", ids)
              .order("created_at", { ascending: false })
              .limit(800),
            supabase.from("board_versions").select("id", { count: "exact", head: true }).in("board_id", ids),
          ])
        : [{ data: [] as VersionRow[] }, { count: 0 }];
      if (cancelled) return;
      const bMap = new Map((b.data ?? []).map((row) => [row.id, row as BoardRow]));
      const vRows = (v.data ?? []) as VersionRow[];
      const vMap = new Map(vRows.map((row) => [row.id, row]));
      const act = new Map<string, number>();
      for (const row of bMap.values()) act.set(row.id, Date.parse(row.created_at));
      for (const row of vRows) {
        const t = Date.parse(row.created_at);
        if (t > (act.get(row.board_id) ?? 0)) act.set(row.board_id, t);
      }
      setBoards(bMap);
      setVersions(vMap);
      setActivity(act);
      setIterations(c.count ?? vRows.length);
      setTicker(
        vRows
          .filter((row) => bMap.has(row.board_id))
          .slice(0, TICKER_MAX)
          .map((row) => ({ id: row.id, text: tickerText(bMap.get(row.board_id)!.display_name, row) })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, event.id]);

  // Realtime: new/updated versions and head moves.
  useEffect(() => {
    const channel = supabase
      .channel(`wall:${event.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "board_versions" }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as VersionRow;
        const board = boardsRef.current.get(row.board_id);
        // Versions arrive for every visible board; keep only this event's.
        const accept = (b: BoardRow) => {
          setVersions((m) => new Map(m).set(row.id, row));
          if (payload.eventType !== "INSERT") return;
          setIterations((n) => n + 1);
          markFresh(row.board_id);
          pushTicker(row, b.display_name);
        };
        if (board) {
          accept(board);
        } else {
          supabase
            .from("boards")
            .select(BOARD_COLUMNS)
            .eq("id", row.board_id)
            .eq("event_id", event.id)
            .maybeSingle()
            .then(({ data }) => {
              if (!data) return;
              setBoards((m) => new Map(m).set(data.id, data as BoardRow));
              accept(data as BoardRow);
            });
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "boards", filter: `event_id=eq.${event.id}` }, (payload) => {
        if (payload.eventType === "DELETE") {
          const id = (payload.old as { id?: string }).id;
          if (id) setBoards((m) => { const n = new Map(m); n.delete(id); return n; });
          return;
        }
        const row = payload.new as BoardRow;
        const prev = boardsRef.current.get(row.id);
        setBoards((m) => new Map(m).set(row.id, row));
        if (!prev || prev.head_version_id !== row.head_version_id) markFresh(row.id);
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    const timerMap = timers.current;
    return () => {
      supabase.removeChannel(channel);
      timerMap.forEach(clearTimeout);
    };
  }, [supabase, markFresh, pushTicker, event.id]);

  const cards = useMemo(() => {
    return Array.from(boards.values())
      .sort((a, b) => (activity.get(b.id) ?? 0) - (activity.get(a.id) ?? 0))
      .slice(0, MAX_CARDS)
      .map((b) => ({
        board: b,
        head: b.head_version_id ? versions.get(b.head_version_id) : undefined,
        strip: lineage(b.head_version_id, versions, 4),
      }));
  }, [boards, versions, activity]);

  // Fit the polaroids to the space actually available (projectors vary wildly).
  const areaRef = useRef<HTMLDivElement>(null);
  const hasCards = cards.length > 0;
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setArea({ w: Math.floor(width), h: Math.floor(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasCards]);
  const fit = area && cards.length > 0 ? fitGrid(cards.length, area.w, area.h) : null;

  // Detail view: ?board=<id> so a specific board can be linked or reopened after reload.
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    setOpenId(new URLSearchParams(window.location.search).get("board"));
  }, []);
  const openBoard = useCallback((id: string | null) => {
    setOpenId(id);
    const u = new URL(window.location.href);
    if (id) u.searchParams.set("board", id);
    else u.searchParams.delete("board");
    window.history.replaceState(null, "", u);
  }, []);
  const closeDetail = useCallback(() => openBoard(null), [openBoard]);
  const openBoardRow = openId ? boards.get(openId) : undefined;
  const openVersions = useMemo(
    () => (openId ? Array.from(versions.values()).filter((v) => v.board_id === openId) : []),
    [openId, versions],
  );
  const openIdx = cards.findIndex((c) => c.board.id === openId);
  const step = (d: number) =>
    openIdx >= 0 && cards.length > 1
      ? () => openBoard(cards[(openIdx + d + cards.length) % cards.length].board.id)
      : undefined;

  // Ideas on the wall = ideas in every board's current head (falls back to 0 until loaded).
  const ideaCount = useMemo(() => {
    let n = 0;
    for (const b of boards.values()) {
      const head = b.head_version_id ? versions.get(b.head_version_id) : undefined;
      n += ideasOf(head).length;
    }
    return n;
  }, [boards, versions]);

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden text-[#2A1E16] [color-scheme:light]"
      style={{
        background:
          "radial-gradient(rgba(0,0,0,.09) 1px, transparent 1.6px) 0 0 / 7px 7px, radial-gradient(ellipse at 50% 40%, #C49770 0%, #B98A5E 55%, #A97B51 100%)",
      }}
    >
      <style>{`
        @keyframes wall-fade-in { from { opacity: 0 } to { opacity: 1 } }
        .wall-fade-in { animation: wall-fade-in 1.2s ease-out both }
        @keyframes wall-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
        .wall-marquee { animation: wall-marquee 60s linear infinite }
        @keyframes wall-pulse { 0%,100% { opacity: 1 } 50% { opacity: .35 } }
        .wall-pulse { animation: wall-pulse 1.6s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .wall-fade-in, .wall-marquee, .wall-pulse { animation: none } }
      `}</style>
      <div className="grid min-h-0 flex-1 grid-cols-[1fr_300px] gap-10 px-10 pt-7">
        <section className="flex min-h-0 flex-col">
          <h1 className="line-clamp-2 font-hand text-[64px] leading-[60px] text-[#2A1E16]">{event.name}</h1>
          <div className="mb-6 mt-2 flex items-center gap-3 text-[16px] font-medium">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[13px] font-semibold ${
                live ? "bg-[rgba(255,255,255,.9)] text-[#221A14]" : "bg-[rgba(255,255,255,.55)] text-[#6B5747]"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${live ? "wall-pulse bg-[#E2765C]" : "bg-[#9C8B7E]"}`} />
              {live ? "En vivo" : "Conectando…"}
            </span>
            <span>
              {plural(boards.size, "tablero", "tableros")} · {plural(ideaCount, "idea", "ideas")} ·{" "}
              {plural(iterations, "iteración", "iteraciones")}
            </span>
          </div>
          {cards.length === 0 ? (
            <div className="grid flex-1 place-items-center rounded-[20px] border-2 border-dashed border-[rgba(42,30,22,.25)] text-center">
              <p className="font-hand text-[44px] text-[rgba(42,30,22,.7)]">
                Escanea el QR y clava el primer sueño de la sala
              </p>
            </div>
          ) : (
            // Inner padding leaves room for pushpins, tilt and the fresh-card scale-up.
            <div ref={areaRef} className="relative min-h-0 flex-1 px-3 pb-5 pt-5">
              {fit && fit.width > 0 && (
                <div
                  className="grid h-full content-center justify-center"
                  style={{
                    gridTemplateColumns: `repeat(${fit.cols}, ${fit.width}px)`,
                    columnGap: GAP_X,
                    rowGap: GAP_Y,
                  }}
                >
                  {cards.map(({ board, head, strip }) => (
                    <div key={board.id} className="group/card relative">
                      <button
                        type="button"
                        onClick={() => openBoard(board.id)}
                        aria-label={`Ver el tablero de ${board.display_name}`}
                        className="group block w-full rounded-[3px] text-left outline-none transition-transform duration-300 hover:-translate-y-1 focus-visible:ring-4 focus-visible:ring-[#E2765C]"
                      >
                        <WallCard
                          id={board.id}
                          name={board.display_name}
                          head={head}
                          strip={strip}
                          fresh={fresh.has(board.id)}
                          width={fit.width}
                        />
                      </button>
                      {me && board.user_id === me && (
                        <Link
                          href={`/board/${board.id}?from=wall`}
                          className="absolute right-3 top-3 z-10 inline-flex h-9 items-center gap-1 rounded-full bg-[#E2765C] px-3.5 text-[14px] font-semibold text-[#FFFFFF] shadow-[0_4px_12px_rgba(0,0,0,.25)] transition-opacity hover:bg-[#D2654B] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/card:opacity-100"
                        >
                          ✎ Editar
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
        <div className="pt-6">
          <QrPanel path={`/e/${event.slug}`} />
        </div>
      </div>
      <Ticker items={ticker} />
      {openBoardRow && (
        <BoardDetail
          board={openBoardRow}
          canEdit={!!me && openBoardRow.user_id === me}
          versions={openVersions}
          onClose={closeDetail}
          onPrev={step(-1)}
          onNext={step(1)}
        />
      )}
    </div>
  );
}
