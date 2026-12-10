"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AREAS, MODIFIERS, type IterateOp } from "@/lib/board";
import { FunctionError, iterate, iterateStream, type BoardVersion } from "@/lib/functions";
import { ideasOf, useBoard } from "./use-board";
import { IdeaCard, type IdeaAction } from "./IdeaCard";
import { VersionTimeline } from "./VersionTimeline";
import { CompareView } from "./CompareView";
import { Bubble, Chip } from "@/components/nova/NovaChat";

const MAX_NOVA = 300;
const MAX_NOVA_TURNS = 12;
/** Ops that call image/photo providers → shimmer on the touched ideas. */
const SLOW_OPS: IterateOp[] = ["regenerate", "restyle", "swap_photo", "add_idea", "nova"];

export function BoardView({ boardId }: { boardId: string }) {
  const { board, setBoard, versions, head, isOwner, loading, notFound, live, applyVersion } = useBoard(boardId);

  const [viewId, setViewId] = useState<string | null>(null); // null = follow head
  const [timelineSel, setTimelineSel] = useState<string | null>(null);
  const [compare, setCompare] = useState<[string, string] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busyIdeas, setBusyIdeas] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [novaInput, setNovaInput] = useState("");
  const [novaReply, setNovaReply] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shown: BoardVersion | null = useMemo(
    () => (viewId ? (versions.find((v) => v.id === viewId) ?? head) : head),
    [viewId, versions, head],
  );
  const ideas = ideasOf(shown);
  const isBranching = !!shown && !!head && shown.id !== head.id;
  const novaTurns = versions.filter((v) => v.op === "nova").length;
  const pendingRemote = shown?.status === "pending" && busyIdeas.size === 0;

  async function run(op: IterateOp, ideaIds: string[], args: Record<string, unknown> = {}) {
    if (!board || !shown) return;
    setError(null);
    setBusy(true);
    if (SLOW_OPS.includes(op)) {
      const targets = ideaIds.length ? ideaIds : ideas.filter((i) => !i.locked).map((i) => i.idea_id);
      setBusyIdeas(new Set(targets));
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
    } catch (e) {
      setError(friendly(e));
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
      case "edit_affirmation":
        return run("edit_affirmation", [ideaId], { text: a.text });
      case "lock":
        return run("lock", [ideaId], { locked: a.locked });
      case "remove_idea":
        return run("remove_idea", [ideaId]);
    }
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
    return <p className="p-8 text-center text-ink-muted">Cargando tablero…</p>;
  }
  if (notFound || !board) {
    return (
      <div className="p-8 text-center">
        <p className="font-display text-2xl">No encontramos este tablero</p>
        <Link href="/" className="mt-3 inline-block text-cordillera">
          Crear el mío
        </Link>
      </div>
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

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pb-32 pt-6 md:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">{board.display_name}</p>
          <h1 className="font-display text-3xl leading-tight md:text-4xl">
            {board.title} · {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}
          </h1>
          {shown && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-pill border border-mostaza px-2 py-0.5 font-semibold">v{shown.n}</span>
              <span className="text-ink-muted">{shown.label}</span>
              {shown.status === "pending" && <span className="text-ink-muted">· generando…</span>}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3 text-sm">
          {live && (
            <span className="inline-flex items-center gap-1.5 rounded-pill bg-cordillera-soft px-2.5 py-1 text-xs font-semibold text-cordillera">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cordillera" /> en vivo
            </span>
          )}
          <Link href="/wall" className="text-cordillera">
            Muro
          </Link>
          {!isOwner && (
            <Link href="/" className="text-cordillera">
              Crear el mío
            </Link>
          )}
        </div>
      </header>

      {isBranching && shown && (
        <div className="flex flex-wrap items-center gap-2 rounded-vb-md border border-mostaza bg-surface-raised px-3 py-2 text-sm">
          <span>
            Estás viendo <b>v{shown.n}</b>.{" "}
            {isOwner ? "Si iteras desde aquí, se crea una rama." : "No es la versión actual."}
          </span>
          {isOwner && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setHead(shown.id)}
              className="rounded-pill border border-line px-3 py-0.5"
            >
              Volver aquí
            </button>
          )}
          <button type="button" onClick={() => setViewId(null)} className="text-cordillera">
            Ver la actual
          </button>
        </div>
      )}

      {/* Collage */}
      {ideas.length === 0 ? (
        <div className="grid min-h-[300px] place-items-center rounded-vb-lg bg-surface-raised p-8 text-center shadow-card">
          <div>
            <div className="vb-shimmer mx-auto mb-4 h-24 w-40 rounded-vb-md bg-terracota-soft" />
            <p className="font-display text-xl">Nova está creando tu tablero…</p>
            <p className="text-sm text-ink-muted">Las imágenes aparecen solas en unos segundos.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-flow-row-dense grid-cols-2 gap-3 md:grid-cols-3">
          {ideas.map((idea, i) => (
            <IdeaCard
              key={idea.idea_id}
              idea={idea}
              big={i === 0}
              owner={isOwner}
              selected={selected.has(idea.idea_id)}
              generating={busyIdeas.has(idea.idea_id) || (pendingRemote && !idea.locked)}
              onToggleSelect={() => toggle(idea.idea_id)}
              onAction={(a) => onIdeaAction(idea.idea_id, a)}
              canRemove={ideas.length > 1}
            />
          ))}
          {isOwner && ideas.length < 8 && (
            <div className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-vb-md border-2 border-dashed border-line p-3 text-center">
              {adding ? (
                <>
                  <p className="text-sm text-ink-muted">¿Qué área sumamos?</p>
                  <div className="flex flex-wrap justify-center gap-1.5">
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
                  <button type="button" onClick={() => setAdding(false)} className="text-xs text-ink-muted">
                    Cancelar
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setAdding(true)} className="text-sm font-medium text-ink">
                  + Añadir idea
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {error && <p className="rounded-vb-md bg-terracota-soft px-3 py-2 text-sm">{error}</p>}

      {/* Style chips + Nova */}
      {isOwner && ideas.length > 0 && (
        <section className="flex flex-col gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
            {sel.length ? `Aplicar a ${sel.length} seleccionada${sel.length > 1 ? "s" : ""}` : "Aplicar a todo"}
          </p>
          <div className="flex flex-wrap gap-2">
            {Object.keys(MODIFIERS).map((m) => (
              <Chip key={m} disabled={busy} on={shown?.modifiers.includes(m)} onClick={() => run("restyle", sel, { modifier: m })}>
                {m}
              </Chip>
            ))}
          </div>

          {(novaReply || (busy && novaReply === "")) && <Bubble from="assistant">{novaReply || "…"}</Bubble>}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const msg = novaInput.trim().slice(0, MAX_NOVA);
              if (!msg) return;
              setNovaInput("");
              run("nova", sel, { message: msg });
            }}
          >
            <input
              value={novaInput}
              maxLength={MAX_NOVA}
              disabled={novaTurns >= MAX_NOVA_TURNS}
              onChange={(e) => setNovaInput(e.target.value)}
              placeholder={
                novaTurns >= MAX_NOVA_TURNS
                  ? "Nova ya iteró mucho este tablero; usa los botones"
                  : sel.length
                    ? `Pídele a Nova algo para ${sel.length} idea${sel.length > 1 ? "s" : ""}…`
                    : "Pídele a Nova… (ej. «el viaje y la carrera de noche»)"
              }
              className="h-11 min-w-0 flex-1 rounded-vb-md border border-line bg-surface-raised px-3 text-ink"
            />
            <button
              disabled={busy || !novaInput.trim()}
              className="h-11 rounded-pill bg-terracota px-5 font-semibold text-terracota-on disabled:opacity-40"
            >
              {busy ? "…" : "Enviar"}
            </button>
          </form>
        </section>
      )}

      {/* Timeline */}
      {versions.length > 0 && (
        <section className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
            Línea de tiempo · {versions.length} {versions.length === 1 ? "versión" : "versiones"}
          </p>
          <VersionTimeline
            versions={versions}
            headId={head?.id ?? null}
            selectedId={timelineSel}
            onSelect={(id) => setTimelineSel((cur) => (cur === id ? null : id))}
          />
          {tlSelected && (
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
              {isOwner && (
                <Chip onClick={() => setViewId(tlSelected.id)}>Iterar desde aquí</Chip>
              )}
              {shown && tlSelected.id !== shown.id && (
                <Chip onClick={() => setCompare([tlSelected.id, shown.id])}>Comparar con v{shown.n}</Chip>
              )}
            </div>
          )}
        </section>
      )}

      {compareVersions && (
        <CompareView a={compareVersions[0]} b={compareVersions[1]} onClose={() => setCompare(null)} />
      )}

      {/* Multi-select bar */}
      {isOwner && sel.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised px-4 py-3 shadow-card backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
            <b className="mr-1 text-sm">
              {sel.length} {sel.length === 1 ? "idea seleccionada" : "ideas seleccionadas"}
            </b>
            <Chip disabled={busy} onClick={() => run("regenerate", sel)}>↻ Regenerar</Chip>
            <Chip disabled={busy} onClick={() => run("swap_photo", sel)}>⇄ Otras fotos</Chip>
            <Chip disabled={busy} onClick={() => run("lock", sel, { locked: true })}>🔒 Fijar</Chip>
            <Chip disabled={busy || !canRemove} onClick={() => run("remove_idea", removable)}>
              ✕ Quitar
            </Chip>
            <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-sm text-cordillera">
              Limpiar
            </button>
          </div>
        </div>
      )}
    </div>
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
