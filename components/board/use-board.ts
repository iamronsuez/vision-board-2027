"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Board, BoardVersion } from "@/lib/functions";
import type { Idea, Layout } from "@/lib/board";

export function ideasOf(v: BoardVersion | null | undefined): Idea[] {
  const layout = v?.layout as unknown as Layout | null;
  return Array.isArray(layout?.ideas) ? layout!.ideas : [];
}

function upsert(list: BoardVersion[], v: BoardVersion) {
  const i = list.findIndex((x) => x.id === v.id);
  const next = i === -1 ? [...list, v] : list.map((x) => (x.id === v.id ? v : x));
  return next.sort((a, b) => a.n - b.n);
}

/** Loads a board + all its versions and keeps both live via Realtime. */
export function useBoard(boardId: string) {
  const [board, setBoard] = useState<Board | null>(null);
  const [versions, setVersions] = useState<BoardVersion[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    (async () => {
      const [{ data: session }, { data: b }, { data: vs }] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from("boards").select("*").eq("id", boardId).maybeSingle(),
        supabase.from("board_versions").select("*").eq("board_id", boardId).order("n"),
      ]);
      if (cancelled) return;
      setUserId(session.session?.user.id ?? null);
      if (!b) setNotFound(true);
      setBoard(b ?? null);
      setVersions(vs ?? []);
      setLoading(false);
    })();

    const channel = supabase
      .channel(`board:${boardId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "board_versions", filter: `board_id=eq.${boardId}` },
        (payload) => {
          if (payload.eventType === "DELETE") return;
          setVersions((prev) => upsert(prev, payload.new as BoardVersion));
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "boards", filter: `id=eq.${boardId}` },
        (payload) => setBoard(payload.new as Board),
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));

    const { data: authSub } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user.id ?? null));

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
      authSub.subscription.unsubscribe();
    };
  }, [boardId]);

  const head = useMemo(() => {
    if (!versions.length) return null;
    return versions.find((v) => v.id === board?.head_version_id) ?? versions[versions.length - 1];
  }, [versions, board?.head_version_id]);

  /** Apply a version returned by `iterate` immediately (Realtime may lag). */
  function applyVersion(v: BoardVersion) {
    setVersions((prev) => upsert(prev, v));
  }

  return {
    board,
    setBoard,
    versions,
    head,
    userId,
    isOwner: !!board && !!userId && board.user_id === userId,
    loading,
    notFound,
    live,
    applyVersion,
  };
}
