"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AREAS, MAX_IDEAS, MODIFIERS, type IterateOp, type Layout } from "@/lib/board";
import { FunctionError, iterate, iterateStream, type BoardVersion } from "@/lib/functions";
import { ideasOf, useBoard } from "./use-board";
import { IdeaCard, PhotoCredit, type IdeaAction } from "./IdeaCard";
import { VersionTimeline } from "./VersionTimeline";
import { pickImage, uploadPhoto } from "@/lib/upload";
import { CompareView } from "./CompareView";
import { SnapsSection } from "./SnapsSection";
import { RemixButton } from "./RemixButton";
import { BoardCollage } from "./BoardCollage";
import { Chip } from "@/components/nova/NovaChat";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { createClient } from "@/lib/supabase/client";
import { createInEventPath, eventPath } from "@/lib/events";

const MAX_NOVA = 300;
const MAX_NOVA_TURNS = 40;
/** Ops that call image/photo providers → "Generando…" on the touched ideas. */
const SLOW_OPS: IterateOp[] = ["regenerate", "restyle", "swap_photo", "add_idea", "nova", "upload"];
const QUICK_REPLIES = ["todo más cálido", "el viaje de noche", "acuarela", "agrega una idea de hogar"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function BoardView({ boardId }: { boardId: string }) {
  const { board, setBoard, versions, head, isOwner, loading, notFound, live, applyVersion } = useBoard(boardId);

  const [viewId, setViewId] = useState<string | null>(null); // null = follow head
  const [timelineSel, setTimelineSel] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [compare, setCompare] = useState<[string, string] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busyIdeas, setBusyIdeas] = useState<Set<string>>(new Set());
  // Image URL each busy idea had when the op started: once it changes, that image has landed.
  const startUrls = useRef<Map<string, string | null>>(new Map());
  const [busy, setBusy] = useState(false);
  const [novaInput, setNovaInput] = useState("");
  const [novaReply, setNovaReply] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fromWall, setFromWall] = useState(false);
  // The board is a collage; "Ideas" is the grid to iterate each idea.
  const [view, setView] = useState<"collage" | "ideas">("collage");
  useEffect(() => setFromWall(new URLSearchParams(location.search).get("from") === "wall"), []);
  // The event this board is shared in (null: private board).
  const [event, setEvent] = useState<{ slug: string; name: string } | null>(null);
  const eventId = board?.event_id ?? null;
  useEffect(() => {
    if (!eventId) return setEvent(null);
    createClient()
      .from("events")
      .select("slug, name")
      .eq("id", eventId)
      .maybeSingle()
      .then(({ data }) => setEvent(data));
  }, [eventId]);
  const [selStyles, setSelStyles] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shown: BoardVersion | null = useMemo(
    () => (viewId ? (versions.find((v) => v.id === viewId) ?? head) : head),
    [viewId, versions, head],
  );
  const ideas = ideasOf(shown);
  const snaps = (shown?.layout as unknown as Layout | null)?.snaps ?? [];
  const isBranching = !!shown && !!head && shown.id !== head.id;
  const novaTurns = versions.filter((v) => v.op === "nova").length;
  const pendingRemote = shown?.status === "pending" && busyIdeas.size === 0;

  async function run(op: IterateOp, ideaIds: string[], args: Record<string, unknown> = {}) {
    if (!board || !shown) return;
    setError(null);
    setBusy(true);
    if (SLOW_OPS.includes(op)) {
      const targets = ideaIds.length ? ideaIds : ideas.filter((i) => !i.locked).map((i) => i.idea_id);
      setBusyIdeas(new Set(op === "add_idea" || (op === "upload" && !ideaIds.length) ? [] : targets));
      startUrls.current = new Map(ideas.map((i) => [i.idea_id, i.image.url]));
    }
    try {
      const req = { board_id: board.id, from_version_id: shown.id, op, idea_ids: ideaIds, args };
      // Nova's reply streams into the bubble token by token while the version is applied.
      if (op === "nova") setNovaReply("");
      const res =
        op === "nova"
          ? await iterateStream(req, (delta) => setNovaReply((r) => (r ?? "") + delta))
          : await iterate(req);
      if (res?.version) {
        applyVersion(res.version);
        setBoard((b) => (b ? { ...b, head_version_id: res.version!.id } : b));
      }
      // nova may return version=null (no change) but always a reply.
      if (op === "nova") setNovaReply(res?.reply ?? res?.version?.label ?? "¡Listo!");
      setViewId(null);
      setSelected(new Set());
      setSelStyles(false);
    } catch (e) {
      setError(friendly(e));
      if (op === "nova") setNovaReply(null);
    } finally {
      setBusy(false);
      setBusyIdeas(new Set());
    }
  }

  function onIdeaAction(ideaId: string, a: IdeaAction) {
    switch (a.op) {
      case "regenerate":
        return run("regenerate", [ideaId]);
      case "restyle":
        return run("restyle", [ideaId], { modifier: a.modifier });
      case "swap_photo":
        return run("swap_photo", [ideaId]);
      case "upload":
        return uploadAndRun([ideaId]);
      case "me":
        return run("regenerate", [ideaId], { with_photo: a.on });
      case "edit_affirmation":
        return run("edit_affirmation", [ideaId], { text: a.text });
      case "lock":
        return run("lock", [ideaId], { locked: a.locked });
      case "remove_idea":
        return run("remove_idea", [ideaId]);
    }
  }

  /** Picks a photo, uploads it and places it: on `ideaIds[0]`, or as a new idea. */
  async function uploadAndRun(ideaIds: string[]) {
    const file = await pickImage(); // must open inside the click
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const path = await uploadPhoto(file);
      await run("upload", ideaIds, { path });
    } catch (e) {
      setError(friendly(e));
    } finally {
      setUploading(false);
    }
  }

  function askNova(message: string) {
    const msg = message.trim().slice(0, MAX_NOVA);
    if (!msg || busy) return;
    setNovaInput("");
    run("nova", [...selected], { message: msg });
  }

  async function setHead(versionId: string) {
    if (!board) return;
    setError(null);
    setBusy(true);
    try {
      await iterate({ board_id: board.id, op: "set_head", args: { version_id: versionId } });
      setBoard((b) => (b ? { ...b, head_version_id: versionId } : b));
      setViewId(null);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (loading) {
    return (
      <>
        <SiteHeader active="me" />
        <p className="p-8 text-center text-ink-muted">Cargando tablero…</p>
      </>
    );
  }
  if (notFound || !board) {
    return (
      <>
        <SiteHeader active={null} />
        <div className="p-8 text-center">
          <p className="text-2xl font-semibold">No encontramos este tablero</p>
          <p className="mt-2 text-ink-muted">Puede que sea privado: los tableros solo se comparten dentro de un evento.</p>
          <Link href="/crear" className="mt-4 inline-flex h-11 items-center rounded-pill bg-accent px-5 font-semibold text-accent-on">
            Crear el mío
          </Link>
        </div>
      </>
    );
  }

  const sel = [...selected];
  const lockedIds = new Set(ideas.filter((i) => i.locked).map((i) => i.idea_id));
  const removable = sel.filter((id) => !lockedIds.has(id));
  const canRemove = removable.length > 0 && removable.length < ideas.length;
  const missingAreas = AREAS.filter((a) => !ideas.some((i) => i.area === a));
  const tlSelected = versions.find((v) => v.id === timelineSel) ?? null;
  const compareVersions =
    compare && versions.find((v) => v.id === compare[0]) && versions.find((v) => v.id === compare[1])
      ? ([versions.find((v) => v.id === compare[0])!, versions.find((v) => v.id === compare[1])!] as const)
      : null;
  const credited = ideas.filter((i) => i.photo?.url && i.photo.credit);
  const novaDisabled = novaTurns >= MAX_NOVA_TURNS;

  // Nova + styles: the side panel on the page, and the right panel of the full-screen editor.
  const novaPanel = (
    <>
      <div className="max-[859px]:hidden">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.05em] text-ink-muted">
          {sel.length
            ? `Aplicar a las ${sel.length} ideas seleccionadas (respeta las fijadas)`
            : "Aplicar a todo el tablero (respeta las fijadas)"}
        </h3>
        <div className="mb-5 flex flex-wrap gap-2">
          {Object.keys(MODIFIERS).map((m) => (
            <Chip key={m} disabled={busy} on={shown?.modifiers.includes(m)} onClick={() => run("restyle", sel, { modifier: m })}>
              {cap(m)}
            </Chip>
          ))}
        </div>
      </div>

      <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.05em] text-ink-muted max-[859px]:mb-1.5">
        Pídele a Nova{sel.length ? " (sobre las seleccionadas)" : ""}
      </h3>
      {novaReply !== null ? (
        <div
          aria-live="polite"
          className="mb-2 rounded-[22px] rounded-bl-[6px] border border-line bg-bg px-3.5 py-2.5 text-sm leading-5 max-[859px]:line-clamp-3"
        >
          {novaReply || "…"}
        </div>
      ) : (
        <div className="mb-2 rounded-[22px] rounded-bl-[6px] border border-line bg-bg px-3.5 py-2.5 text-sm leading-5 max-[859px]:hidden">
          ¡Listo! Aquí está tu tablero con {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}. Juega con cada
          idea por separado o pídeme cambios para varias a la vez.
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          askNova(novaInput);
        }}
      >
        <input
          value={novaInput}
          maxLength={MAX_NOVA}
          disabled={novaDisabled}
          onChange={(e) => setNovaInput(e.target.value)}
          placeholder={
            novaDisabled
              ? "Nova ya iteró mucho este tablero"
              : sel.length
                ? `Algo para ${sel.length} idea${sel.length > 1 ? "s" : ""}…`
                : "Ej.: el viaje de noche"
          }
          className="h-11 min-w-0 flex-1 rounded-[14px] border border-line bg-bg px-3.5 text-[15px] text-ink outline-none focus:border-accent"
        />
        <button
          disabled={busy || !novaInput.trim()}
          className="h-11 shrink-0 rounded-pill bg-accent px-4 font-semibold text-accent-on disabled:opacity-40"
        >
          {busy ? "…" : "Iterar"}
        </button>
      </form>
      <p className="mt-2 text-xs leading-5 text-ink-muted max-[859px]:hidden">
        Prueba: «el viaje y la carrera de noche», «todo más cálido», «agrega una idea de hogar», «quita
        finanzas», «otra foto para carrera», «acuarela».
      </p>
      {/* Mobile quick replies */}
      <div className="-mx-1 mt-2 hidden gap-1.5 overflow-x-auto px-1 pb-0.5 max-[859px]:flex [&>*]:shrink-0 [&>*]:whitespace-nowrap">
        {QUICK_REPLIES.map((q) => (
          <Chip key={q} disabled={busy || novaDisabled} onClick={() => askNova(q)}>
            {q}
          </Chip>
        ))}
      </div>
    </>
  );


  return (
    <>
      <SiteHeader active={isOwner ? "me" : null} />
      <div className={`mx-auto w-full ${view === "collage" && ideas.length > 0 ? "max-w-[2400px]" : "max-w-[1180px]"} px-4 pb-16 pt-3 md:px-6 max-[859px]:pb-[200px]`}>
        {/* Title */}
        <div className="mb-3.5">
          {fromWall && (
            <Link href={`/wall?board=${board.id}`} className="text-sm font-medium text-ink-muted hover:text-ink">
              ← Volver al muro
            </Link>
          )}
          {!fromWall && event && (
            <Link href={eventPath(event.slug)} className="text-sm font-medium text-ink-muted hover:text-ink">
              ← {event.name}
            </Link>
          )}
          {!isOwner && <p className="text-sm font-medium text-ink-muted">Tablero de {board.display_name}</p>}
          {isOwner && !event && !board.event_id && (
            <p className="text-sm font-medium text-ink-muted" title="Solo tú lo ves. Para compartirlo, créalo dentro de un evento.">
              🔒 Privado · solo tú lo ves
            </p>
          )}
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <h1 className="min-w-0 text-[22px] font-semibold leading-tight tracking-[-0.02em] md:text-[28px]">
              {board.title} · {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}
            </h1>
            {ideas.length > 0 && (
              <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                <RemixButton
                  boardId={board.id}
                  eventId={board.event_id}
                  sourceName={board.display_name}
                  own={isOwner}
                  autoOpen
                  className="rounded-pill bg-chip px-3.5 py-2 text-sm font-semibold hover:bg-accent-soft hover:text-accent"
                />
                <Link
                  href={`/board/${board.id}/imprimir/frases`}
                  title="Imprime el 2027 y tus frases con letras recortadas de revista"
                  className="rounded-pill bg-chip px-3.5 py-2 text-sm font-semibold hover:bg-accent-soft hover:text-accent"
                >
                  ✂️ Frases
                </Link>
                <Link
                  href={`/board/${board.id}/imprimir${fromWall ? "?from=wall" : ""}`}
                  className="rounded-pill bg-chip px-3.5 py-2 text-sm font-semibold hover:bg-accent-soft hover:text-accent"
                >
                  🖨 Imprimir
                </Link>
              </div>
            )}
          </div>
          {shown && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-ink-muted">
              <b className="text-ink">v{shown.n}</b> · {shown.label}
              {shown.status === "pending" && <span>· generando…</span>}
              {live && (
                <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" /> en vivo
                </span>
              )}
              {isBranching && (
                <span className="ml-1 rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
                  {isOwner ? `La próxima iteración sale de v${shown.n} (rama)` : "Viendo una versión anterior"}
                </span>
              )}
            </p>
          )}
        </div>

        {ideas.length > 0 && (
          <div className="mb-3 flex items-center gap-1 rounded-pill bg-chip p-1 text-sm font-semibold sm:inline-flex">
            {(
              [
                ["collage", "🖼 Collage"],
                ["ideas", isOwner ? "💡 Ideas · editar" : "💡 Ideas"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setView(v);
                  setSelected(new Set());
                }}
                className={`flex-1 rounded-pill px-4 py-1.5 sm:flex-none ${view === v ? "bg-bg shadow-sm" : "text-ink-muted hover:text-ink"}`}
              >
                {l}
              </button>
            ))}
          </div>
        )}

        {ideas.length > 0 && view === "collage" && (
          <div className="mb-6">
            <BoardCollage
              boardId={board.id}
              layout={shown?.layout as unknown as Layout | null}
              owner={isOwner}
              editable={!isBranching && shown?.status !== "pending" && !busy}
              pending={shown?.status === "pending"}
              lockedReason={
                isBranching
                  ? "Estás viendo una versión anterior: vuelve a la actual para mover las fotos."
                  : shown?.status === "pending" || busy
                    ? "Espera a que terminen las imágenes para mover las fotos."
                    : null
              }
              onVersion={applyVersion}
              onError={(m) => setError(m)}
              onIdeaAction={(id, op) => run(op, [id])}
              onSelectIdea={(id) => setSelected(new Set(id ? [id] : []))}
              novaPanel={isOwner ? novaPanel : null}
              photosPanel={
                <SnapsSection
                  compact
                  boardId={board.id}
                  snaps={snaps}
                  owner={isOwner}
                  editable={!isBranching && shown?.status !== "pending" && !busy}
                  onVersion={applyVersion}
                />
              }
            />
          </div>
        )}

        <div className="grid items-start gap-6 min-[860px]:grid-cols-[minmax(0,1fr)_320px]">
          {/* ===== Left: board ===== */}
          <div className="min-w-0">
            {view !== "ideas" ? null : isOwner && sel.length > 0 ? (
              <div className="sticky top-[62px] z-20 mb-3 rounded-[14px] bg-accent-soft px-3 py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2 max-[859px]:-mx-3 max-[859px]:flex-nowrap max-[859px]:overflow-x-auto max-[859px]:px-3 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
                  <b className="mr-1 text-accent">
                    {sel.length} {sel.length === 1 ? "idea seleccionada" : "ideas seleccionadas"}
                  </b>
                  <Chip disabled={busy} onClick={() => run("regenerate", sel)}>↻ Regenerar</Chip>
                  <Chip disabled={busy} onClick={() => run("swap_photo", sel)}>⇄ Otras fotos</Chip>
                  <Chip disabled={busy} on={selStyles} onClick={() => setSelStyles((s) => !s)}>✦ Estilo</Chip>
                  <Chip disabled={busy} onClick={() => run("lock", sel, { locked: true })}>Fijar</Chip>
                  <Chip disabled={busy || !canRemove} onClick={() => run("remove_idea", removable)}>Quitar</Chip>
                  <Chip onClick={() => setSelected(new Set())}>Limpiar</Chip>
                </div>
                {selStyles && (
                  <div className="mt-2 flex flex-wrap gap-2 max-[859px]:-mx-3 max-[859px]:flex-nowrap max-[859px]:overflow-x-auto max-[859px]:px-3 [&>*]:shrink-0 [&>*]:whitespace-nowrap">
                    {Object.keys(MODIFIERS).map((m) => (
                      <Chip key={m} disabled={busy} onClick={() => run("restyle", sel, { modifier: m })}>
                        {cap(m)}
                      </Chip>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              isOwner &&
              ideas.length > 0 && (
                <p className="mb-2.5 text-[13px] text-ink-muted">
                  <span className="[@media(hover:none)]:hidden">Marca varias ideas con el círculo para iterarlas juntas.</span>
                  <span className="hidden [@media(hover:none)]:inline">
                    Mantén presionada una idea para seleccionar varias. Toca ⋯ para sus acciones.
                  </span>
                </p>
              )
            )}

            {isBranching && shown && (
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[14px] bg-surface-soft px-3 py-2 text-sm">
                <span>
                  Estás viendo <b>v{shown.n}</b>.{" "}
                  {isOwner ? "Si iteras desde aquí, se crea una rama." : "No es la versión actual."}
                </span>
                {isOwner && (
                  <Chip disabled={busy} onClick={() => setHead(shown.id)}>
                    Volver aquí
                  </Chip>
                )}
                <Chip onClick={() => setViewId(null)}>Ver la actual</Chip>
              </div>
            )}

            {error && <p className="mb-3 rounded-[14px] bg-accent-soft px-3 py-2 text-sm text-ink">{error}</p>}

            {ideas.length > 0 && view === "collage" ? null : ideas.length === 0 ? (
              <div className="columns-2 gap-2 md:columns-3 md:gap-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className={`vb-shimmer mb-2 break-inside-avoid rounded-card bg-chip md:mb-3 ${
                      i % 3 === 0 ? "h-[260px] md:h-[320px]" : "h-[200px] md:h-[230px]"
                    }`}
                  />
                ))}
                <p className="break-inside-avoid pt-1 text-sm text-ink-muted">
                  Nova está creando tu tablero… las imágenes aparecen solas en unos segundos.
                </p>
              </div>
            ) : (
              <div className="columns-2 gap-2 md:columns-3 md:gap-3 min-[1180px]:columns-4">
                {ideas.map((idea, i) => (
                  <IdeaCard
                    key={idea.idea_id}
                    idea={idea}
                    index={i}
                    owner={isOwner}
                    selected={selected.has(idea.idea_id)}
                    selecting={sel.length > 0}
                    generating={
                    (busyIdeas.has(idea.idea_id) && startUrls.current.get(idea.idea_id) === idea.image.url) ||
                    (pendingRemote && !idea.locked)
                  }
                    onToggleSelect={() => toggle(idea.idea_id)}
                    onAction={(a) => onIdeaAction(idea.idea_id, a)}
                    canRemove={ideas.length > 1}
                  />
                ))}
                {isOwner && ideas.length < MAX_IDEAS && (
                  <div className="mb-2 break-inside-avoid md:mb-3">
                    {adding ? (
                      <div className="flex flex-col gap-2 rounded-card border-2 border-dashed border-line p-3">
                        <p className="text-sm font-medium text-ink-muted">¿Qué área sumamos?</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(missingAreas.length ? missingAreas : AREAS).map((a) => (
                            <Chip
                              key={a}
                              disabled={busy}
                              onClick={() => {
                                setAdding(false);
                                run("add_idea", [], { area: a });
                              }}
                            >
                              {a}
                            </Chip>
                          ))}
                        </div>
                        <button type="button" onClick={() => setAdding(false)} className="self-start text-xs text-ink-muted">
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setAdding(true)}
                          disabled={busy || uploading}
                          className="block h-16 flex-1 rounded-card border-2 border-dashed border-line font-semibold text-ink-muted hover:border-accent hover:text-accent disabled:opacity-50"
                        >
                          + Añadir idea
                        </button>
                        <button
                          type="button"
                          onClick={() => uploadAndRun([])}
                          disabled={busy || uploading}
                          title="Sube una foto y Nova la convierte en una idea, con título y frase"
                          className="block h-16 flex-1 rounded-card border-2 border-dashed border-line font-semibold text-ink-muted hover:border-accent hover:text-accent disabled:opacity-50"
                        >
                          {uploading ? "Subiendo…" : busy && !adding ? "Nova mira tu foto…" : "📷 Idea con foto"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {ideas.length > 0 && (
              <p className="mt-1 text-xs leading-5 text-ink-muted">
                Cada idea: imagen generada con FLUX
                {credited.length > 0 && (
                  <>
                    {" + foto real: "}
                    {credited.map((idea, i) => (
                      <span key={idea.idea_id}>
                        {i > 0 && " · "}
                        <PhotoCredit idea={idea} inline />
                      </span>
                    ))}
                  </>
                )}
                <span className="whitespace-nowrap">
                  {" "}
                  · <span className="inline-block h-2 w-2 rounded-full bg-accent align-middle" /> anillo coral: cambió en esta versión
                </span>
              </p>
            )}

            {ideas.length > 0 && (
              <SnapsSection
                boardId={board.id}
                snaps={snaps}
                owner={isOwner}
                editable={!isBranching && shown?.status !== "pending" && !busy}
                onVersion={applyVersion}
              />
            )}

            {/* Historial (collapsed by default) */}
            {versions.length > 0 && (
              <section className="mt-6">
                <button
                  type="button"
                  onClick={() => setHistoryOpen((o) => !o)}
                  aria-expanded={historyOpen}
                  className="inline-flex h-9 items-center gap-1.5 rounded-pill bg-chip px-3.5 text-sm font-semibold"
                >
                  🕘 Historial · {versions.length} {versions.length === 1 ? "versión" : "versiones"}
                  <span className={`text-xs transition-transform ${historyOpen ? "rotate-180" : ""}`}>▾</span>
                </button>
                {historyOpen && (
                  <div className="mt-3 flex flex-col gap-2">
                    <VersionTimeline
                      versions={versions}
                      headId={head?.id ?? null}
                      selectedId={timelineSel}
                      onSelect={(id) => setTimelineSel((cur) => (cur === id ? null : id))}
                    />
                    {tlSelected ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="mr-1">
                          <b>v{tlSelected.n}</b> <span className="text-ink-muted">· {tlSelected.label}</span>
                        </span>
                        <Chip onClick={() => setViewId(tlSelected.id)} on={viewId === tlSelected.id}>
                          Ver
                        </Chip>
                        {isOwner && tlSelected.id !== head?.id && (
                          <Chip disabled={busy} onClick={() => setHead(tlSelected.id)}>
                            Volver aquí
                          </Chip>
                        )}
                        {isOwner && <Chip onClick={() => setViewId(tlSelected.id)}>Iterar desde aquí</Chip>}
                        {shown && tlSelected.id !== shown.id && (
                          <Chip onClick={() => setCompare([tlSelected.id, shown.id])}>Comparar con v{shown.n}</Chip>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-ink-muted">Toca una versión para verla, volver a ella o compararla.</p>
                    )}
                  </div>
                )}
              </section>
            )}

            {compareVersions && (
              <div className="mt-4">
                <CompareView a={compareVersions[0]} b={compareVersions[1]} onClose={() => setCompare(null)} />
              </div>
            )}
          </div>

          {/* ===== Right: Nova panel (fixed bottom bar on mobile) ===== */}
          {isOwner ? (
            ideas.length > 0 && (
              <aside
                className="sticky top-[70px] rounded-panel bg-surface-soft p-4 max-[859px]:fixed max-[859px]:inset-x-2 max-[859px]:bottom-2 max-[859px]:top-auto max-[859px]:z-40 max-[859px]:p-3 max-[859px]:shadow-[0_8px_30px_rgba(0,0,0,.18)]"
              >
                {novaPanel}
              </aside>
            )
          ) : (
            <aside
              className="sticky top-[70px] rounded-panel bg-surface-soft p-4 max-[859px]:fixed max-[859px]:inset-x-2 max-[859px]:bottom-2 max-[859px]:top-auto max-[859px]:z-40 max-[859px]:flex max-[859px]:items-center max-[859px]:gap-3 max-[859px]:p-3 max-[859px]:shadow-[0_8px_30px_rgba(0,0,0,.18)]"
            >
              <p className="mb-3 text-[15px] font-semibold leading-snug max-[859px]:mb-0 max-[859px]:flex-1 max-[859px]:text-sm">
                <span className="max-[859px]:hidden">¿Te inspira? Úsalo de base para tu tablero, o cuéntale a Nova tus metas.</span>
                <span className="hidden max-[859px]:inline">¿Te inspira?</span>
              </p>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {ideas.length > 0 && (
                  <RemixButton
                    boardId={board.id}
                    eventId={board.event_id}
                    sourceName={board.display_name}
                    own={false}
                    label="⧉ Usar de base"
                    up
                    className="inline-flex h-11 items-center rounded-pill bg-accent px-5 font-semibold text-accent-on"
                  />
                )}
                <Link
                  href={event ? createInEventPath(event.slug) : "/crear"}
                  className="inline-flex h-11 items-center rounded-pill bg-chip px-5 font-semibold"
                >
                  Desde cero
                </Link>
              </div>
            </aside>
          )}
        </div>
      </div>
    </>
  );
}

function friendly(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const status = e instanceof FunctionError ? e.status : undefined;
  switch (status) {
    case 401:
      return "Tu sesión expiró. Recarga la página.";
    case 403:
      return "Solo quien creó este tablero puede iterarlo.";
    case 404:
      return "No encontramos ese tablero o versión.";
    case 409:
      return `No se pudo aplicar: ${msg}`;
    case 429:
      return `Llegamos a un límite: ${msg}`;
    case 400:
      return `Ese cambio no es posible: ${msg}`;
    default:
      return `Algo falló: ${msg}. Tu tablero sigue igual.`;
  }
}
