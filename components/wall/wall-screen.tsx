"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { WallCard } from "./wall-card";
import { QrPanel } from "./qr-panel";
import { Ticker, type TickerItem } from "./ticker";

const MAX_CARDS = 12;
const FRESH_MS = 5000;
const TICKER_MAX = 12;

function gridShape(n: number) {
  if (n <= 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  if (n <= 9) return { cols: 3, rows: 3 };
  return { cols: 4, rows: 3 };
}

/** Live projector wall: every board's head, evolving in real time (spec §8 /wall). */
export function WallScreen() {
  const supabase = useMemo(() => createClient(), []);
  const [boards, setBoards] = useState<Map<string, BoardRow>>(new Map());
  const [versions, setVersions] = useState<Map<string, VersionRow>>(new Map());
  const [activity, setActivity] = useState<Map<string, number>>(new Map());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [iterations, setIterations] = useState(0);
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [live, setLive] = useState(false);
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
      const [b, v, c] = await Promise.all([
        supabase.from("boards").select(BOARD_COLUMNS).order("created_at", { ascending: false }).limit(200),
        supabase.from("board_versions").select(VERSION_COLUMNS).order("created_at", { ascending: false }).limit(800),
        supabase.from("board_versions").select("id", { count: "exact", head: true }),
      ]);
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
  }, [supabase]);

  // Realtime: new/updated versions and head moves.
  useEffect(() => {
    const channel = supabase
      .channel("wall")
      .on("postgres_changes", { event: "*", schema: "public", table: "board_versions" }, (payload) => {
        if (payload.eventType === "DELETE") return;
        const row = payload.new as VersionRow;
        setVersions((m) => new Map(m).set(row.id, row));
        if (payload.eventType === "INSERT") {
          setIterations((n) => n + 1);
          markFresh(row.board_id);
          const board = boardsRef.current.get(row.board_id);
          if (board) {
            pushTicker(row, board.display_name);
          } else {
            supabase
              .from("boards")
              .select(BOARD_COLUMNS)
              .eq("id", row.board_id)
              .maybeSingle()
              .then(({ data }) => {
                if (!data) return;
                setBoards((m) => new Map(m).set(data.id, data as BoardRow));
                pushTicker(row, data.display_name);
              });
          }
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "boards" }, (payload) => {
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
  }, [supabase, markFresh, pushTicker]);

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

  const { cols, rows } = gridShape(cards.length);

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
          <h1 className="font-hand text-[64px] leading-[60px] text-[#2A1E16]">Santiago sueña 2027</h1>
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
            <div
              className="grid min-h-0 flex-1 gap-x-8 gap-y-9 px-2 pb-6 pt-3"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
              }}
            >
              {cards.map(({ board, head, strip }) => (
                <WallCard
                  key={board.id}
                  id={board.id}
                  name={board.display_name}
                  head={head}
                  strip={strip}
                  fresh={fresh.has(board.id)}
                />
              ))}
            </div>
          )}
        </section>
        <div className="pt-6">
          <QrPanel />
        </div>
      </div>
      <Ticker items={ticker} />
    </div>
  );
}
