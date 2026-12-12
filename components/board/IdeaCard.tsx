"use client";

import { VImage } from "@/components/ui/v-image";
import { useEffect, useRef, useState } from "react";
import { sized } from "@/lib/img";
import { createPortal } from "react-dom";
import { MODIFIERS, type Idea } from "@/lib/board";

const UTM = "utm_source=vision_board&utm_medium=referral";
const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${UTM}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type IdeaAction =
  | { op: "regenerate" }
  | { op: "restyle"; modifier: string }
  | { op: "swap_photo" }
  | { op: "upload" }
  | { op: "me"; on: boolean }
  | { op: "edit_affirmation"; text: string }
  | { op: "lock"; locked: boolean }
  | { op: "remove_idea" };

/** Photographer credit (Unsplash requires name + both links; Openverse shows the CC license). */
export function PhotoCredit({ idea, className = "", inline = false }: { idea: Idea; className?: string; inline?: boolean }) {
  const p = idea.photo;
  if (!p?.url || !p.credit) return null;
  const Tag = inline ? "span" : "p";
  if (p.source === "unsplash") {
    return (
      <Tag className={`text-xs leading-4 text-ink-muted ${className}`}>
        Foto de{" "}
        <a href={withUtm(p.credit_url ?? "https://unsplash.com")} target="_blank" rel="noreferrer" className="underline">
          {p.credit}
        </a>{" "}
        en{" "}
        <a href={withUtm("https://unsplash.com")} target="_blank" rel="noreferrer" className="underline">
          Unsplash
        </a>
      </Tag>
    );
  }
  if (p.source === "pexels") {
    return (
      <Tag className={`text-xs leading-4 text-ink-muted ${className}`}>
        Foto de{" "}
        <a href={p.credit_url ?? "https://www.pexels.com"} target="_blank" rel="noreferrer" className="underline">
          {p.credit}
        </a>{" "}
        en{" "}
        <a href="https://www.pexels.com" target="_blank" rel="noreferrer" className="underline">
          Pexels
        </a>
      </Tag>
    );
  }
  return (
    <Tag className={`text-xs leading-4 text-ink-muted ${className}`}>
      Foto:{" "}
      <a href={p.credit_url ?? "#"} target="_blank" rel="noreferrer" className="underline">
        {p.credit}
      </a>
      {p.license ? ` · ${p.license}` : ""}
    </Tag>
  );
}

/** Masonry heights from the prototype (nth-child rules), mobile first. */
function heightClass(index: number) {
  const k = index + 1;
  const mobile = k % 3 === 1 ? "h-[260px]" : "h-[200px]";
  let desk = "md:h-[240px]";
  if (k % 3 === 1) desk = "md:h-[320px]";
  if (k % 3 === 2) desk = "md:h-[220px]";
  if (k % 4 === 0) desk = "md:h-[280px]";
  return `${mobile} ${desk}`;
}

function hasStyle(idea: Idea, m: string) {
  const s = idea.image?.style ?? [];
  return s.includes(m) || s.includes(MODIFIERS[m]);
}

export function IdeaCard({
  idea,
  index,
  owner,
  selected,
  selecting,
  generating,
  onToggleSelect,
  onAction,
  canRemove = true,
  achieved = false,
}: {
  idea: Idea;
  index: number;
  owner: boolean;
  selected: boolean;
  /** Some idea is selected → a tap on touch toggles selection. */
  selecting: boolean;
  generating: boolean;
  onToggleSelect: () => void;
  onAction: (a: IdeaAction) => void;
  canRemove?: boolean;
  /** A check-in marked it achieved. */
  achieved?: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [text, setText] = useState(idea.affirmation);
  const [flash, setFlash] = useState(idea.changed);
  const press = useRef<{ t: ReturnType<typeof setTimeout> | null; fired: boolean }>({ t: null, fired: false });

  useEffect(() => setText(idea.affirmation), [idea.affirmation]);
  // Ideas that changed in this version keep the coral ring for a few seconds.
  useEffect(() => {
    if (!idea.changed) return setFlash(false);
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 6000);
    return () => clearTimeout(t);
  }, [idea.changed, idea.image?.url, idea.photo?.url, idea.affirmation]);

  const ring = selected
    ? "outline outline-[3px] outline-offset-2 outline-accent"
    : flash
      ? "outline outline-2 outline-offset-[3px] outline-accent"
      : "";

  const act = (a: IdeaAction) => {
    setMenu(false);
    setSheet(false);
    onAction(a);
  };

  // Touch: long-press selects; once selecting, a tap toggles.
  const onPointerDown = (e: React.PointerEvent) => {
    if (!owner || e.pointerType !== "touch" || (e.target as HTMLElement).closest("button,a,input,form")) return;
    press.current.fired = false;
    press.current.t = setTimeout(() => {
      press.current.fired = true;
      navigator.vibrate?.(15);
      onToggleSelect();
    }, 450);
  };
  const cancelPress = () => {
    if (press.current.t) clearTimeout(press.current.t);
    press.current.t = null;
  };
  const onClick = (e: React.MouseEvent) => {
    if (!owner || (e.target as HTMLElement).closest("button,a,input,form")) return;
    if (press.current.fired) {
      press.current.fired = false;
      return;
    }
    if (selecting) onToggleSelect();
  };

  const photo = idea.photo?.url ? idea.photo : null;

  return (
    <article
      className={`group relative mb-2 block break-inside-avoid overflow-hidden rounded-card bg-chip md:mb-3 ${heightClass(index)} ${ring} select-none transition-[outline-color]`}
      onPointerDown={onPointerDown}
      onPointerUp={cancelPress}
      onPointerLeave={cancelPress}
      onPointerCancel={cancelPress}
      onContextMenu={(e) => owner && e.preventDefault()}
      onClick={onClick}
    >
      {idea.image?.url && (
        <VImage
          src={idea.image.url}
          alt={idea.title}
          sizes="(max-width: 768px) 50vw, 360px"
          eager={index < 4}
          draggable={false}
          className={`transition-[filter,opacity] ${generating && !idea.locked ? "blur-md saturate-[.6]" : ""}`}
        />
      )}
      {!idea.image?.url && photo && (
        <VImage src={photo.url} alt={idea.title} sizes="(max-width: 768px) 50vw, 360px" draggable={false} />
      )}

      {photo && idea.image?.url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={sized(photo.url, 160)}
          alt={`Foto: ${photo.query}`}
          title={photo.credit ? `Foto: ${photo.credit}${photo.license ? ` · ${photo.license}` : ""}` : undefined}
          draggable={false}
          className="absolute left-2.5 top-2.5 h-16 w-16 rounded-[10px] border-2 border-white object-cover object-[50%_22%] shadow-[0_4px_12px_rgba(0,0,0,.3)] transition-opacity [@media(hover:hover)]:group-hover:opacity-0"
        />
      )}

      {/* Area + affirmation over a bottom gradient */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-b from-transparent to-black/55 px-3 pb-3 pt-7 text-white">
        <small className="text-[11px] font-medium opacity-85">
          {idea.area}
          {idea.locked ? " · fijada" : ""}
          {idea.image?.ref ? " · contigo" : ""}
        </small>
        {achieved && (
          <span className="mb-1 mt-0.5 inline-block rounded-full bg-[#2F7D4F] px-2 py-0.5 text-[11px] font-semibold">
            ✓ Lograda
          </span>
        )}
        <p className="text-[15px] font-semibold leading-[1.25] [text-wrap:balance]">{idea.affirmation}</p>
      </div>

      {generating && !idea.locked && (
        <div className="absolute inset-0 grid place-items-center bg-black/30 text-sm font-semibold text-white">
          <span className="vb-shimmer rounded-pill px-3 py-1">Generando…</span>
        </div>
      )}

      {owner && (
        <>
          {/* Selection circle */}
          <button
            type="button"
            onClick={onToggleSelect}
            aria-pressed={selected}
            aria-label={selected ? `Quitar ${idea.area} de la selección` : `Seleccionar ${idea.area}`}
            className={`absolute right-2.5 top-2.5 z-[2] grid h-[30px] w-[30px] place-items-center rounded-full border-2 text-sm font-bold text-white ${
              selected ? "border-accent bg-accent" : "border-white bg-black/25"
            }`}
          >
            {selected ? "✓" : ""}
          </button>

          {/* Desktop: hover bar */}
          <div className="absolute left-2.5 right-[46px] top-2.5 z-[2] flex flex-wrap justify-end gap-1.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden">
            {!idea.locked && (
              <>
                <Tb label="Regenerar imagen" onClick={() => act({ op: "regenerate" })}>
                  ↻
                </Tb>
                <Tb label="Estilo" onClick={() => setMenu((m) => !m)}>
                  Estilo
                </Tb>
                <Tb label="Otra foto" onClick={() => act({ op: "swap_photo" })}>
                  ⇄
                </Tb>
                <Tb label="Insertar mi foto" onClick={() => act({ op: "upload" })}>
                  📷
                </Tb>
                {idea.photo?.source === "upload" && (
                  <Tb
                    label={idea.image?.ref ? "Generar sin mi foto" : "Ponerme en la imagen (con mi foto)"}
                    dark={!!idea.image?.ref}
                    onClick={() => act({ op: "me", on: !idea.image?.ref })}
                  >
                    {idea.image?.ref ? "Sin mí" : "✨ Ponerme"}
                  </Tb>
                )}
                <Tb label="Editar frase" onClick={() => setEditing(true)}>
                  ✎
                </Tb>
              </>
            )}
            <Tb label={idea.locked ? "Liberar" : "Fijar"} dark={idea.locked} onClick={() => act({ op: "lock", locked: !idea.locked })}>
              {idea.locked ? "Fijada" : "Fijar"}
            </Tb>
            {!idea.locked && (
              <Tb label="Quitar idea" disabled={!canRemove} onClick={() => act({ op: "remove_idea" })}>
                ✕
              </Tb>
            )}
          </div>
          {menu && (
            <div className="absolute right-[46px] top-12 z-[3] grid min-w-40 gap-0.5 rounded-[14px] bg-bg p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.25)]">
              {Object.keys(MODIFIERS).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => act({ op: "restyle", modifier: m })}
                  className={`rounded-lg px-3 py-2 text-left text-sm hover:bg-accent-soft ${hasStyle(idea, m) ? "font-semibold text-accent" : ""}`}
                >
                  {cap(m)}
                </button>
              ))}
            </div>
          )}

          {/* Touch: ⋯ opens a bottom sheet */}
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label={`Acciones para ${idea.area}`}
            className="absolute right-[46px] top-2.5 z-[2] hidden h-[30px] min-w-[30px] place-items-center rounded-pill bg-white/90 px-2 text-sm font-bold text-[#221A14] [@media(hover:none)]:grid"
          >
            ⋯
          </button>

          {editing && (
            <form
              className="absolute inset-x-2 bottom-2 z-[3] flex gap-2 rounded-[14px] bg-bg p-1.5 shadow-[0_8px_24px_rgba(0,0,0,.25)]"
              onSubmit={(e) => {
                e.preventDefault();
                const t = text.trim();
                if (t && t !== idea.affirmation) act({ op: "edit_affirmation", text: t });
                setEditing(false);
              }}
            >
              <input
                autoFocus
                value={text}
                maxLength={120}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
                className="h-10 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 text-sm text-ink outline-none focus:border-accent"
              />
              <button className="h-10 rounded-pill bg-accent px-4 text-sm font-semibold text-accent-on">OK</button>
            </form>
          )}
        </>
      )}

      {sheet && (
        <ActionSheet
          idea={idea}
          selected={selected}
          canRemove={canRemove}
          onClose={() => setSheet(false)}
          onSelect={() => {
            setSheet(false);
            onToggleSelect();
          }}
          onEdit={() => {
            setSheet(false);
            setEditing(true);
          }}
          onAction={act}
        />
      )}
    </article>
  );
}

function Tb({
  children,
  label,
  onClick,
  dark,
  disabled,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  dark?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`h-8 min-w-8 rounded-pill px-2.5 text-xs font-semibold disabled:opacity-40 ${
        dark ? "bg-[#221A14] text-white" : "bg-white/90 text-[#221A14] hover:bg-white"
      }`}
    >
      {children}
    </button>
  );
}

function ActionSheet({
  idea,
  selected,
  canRemove,
  onClose,
  onSelect,
  onEdit,
  onAction,
}: {
  idea: Idea;
  selected: boolean;
  canRemove: boolean;
  onClose: () => void;
  onSelect: () => void;
  onEdit: () => void;
  onAction: (a: IdeaAction) => void;
}) {
  const [styles, setStyles] = useState(false);
  const row = "flex h-12 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[15px] font-medium hover:bg-chip disabled:opacity-40";
  // Portal: keeps the sheet out of the card's overflow and its click/long-press handlers.
  return createPortal(
    // React events still bubble through portals → stop them so the card's tap/long-press handlers stay out.
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/40"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal
    >
      <div
        className="max-h-[80vh] overflow-y-auto rounded-t-panel bg-bg px-3 pb-[max(16px,env(safe-area-inset-bottom))] pt-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line" />
        <div className="px-3 pb-2">
          <small className="text-xs font-medium text-ink-muted">
            {idea.area}
            {idea.locked ? " · fijada" : ""}
          </small>
          <p className="text-[15px] font-semibold leading-snug">{idea.affirmation}</p>
          <PhotoCredit idea={idea} className="mt-1" />
        </div>
        {!idea.locked && (
          <>
            <button type="button" className={row} onClick={() => onAction({ op: "regenerate" })}>
              <span className="w-5 text-center">↻</span> Regenerar imagen
            </button>
            <button type="button" className={row} onClick={() => setStyles((s) => !s)}>
              <span className="w-5 text-center">✦</span> Estilo
            </button>
            {styles && (
              <div className="flex flex-wrap gap-2 px-3 pb-2">
                {Object.keys(MODIFIERS).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onAction({ op: "restyle", modifier: m })}
                    className={`h-9 rounded-pill px-3.5 text-sm font-medium ${hasStyle(idea, m) ? "bg-accent-soft text-accent" : "bg-chip"}`}
                  >
                    {cap(m)}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className={row} onClick={() => onAction({ op: "swap_photo" })}>
              <span className="w-5 text-center">⇄</span> Otra foto
            </button>
            <button type="button" className={row} onClick={() => onAction({ op: "upload" })}>
              <span className="w-5 text-center">📷</span> Insertar mi foto
            </button>
            {idea.photo?.source === "upload" && (
              <button type="button" className={row} onClick={() => onAction({ op: "me", on: !idea.image?.ref })}>
                <span className="w-5 text-center">✨</span>{" "}
                {idea.image?.ref ? "Generar sin mi foto" : "Ponerme en la imagen"}
              </button>
            )}
            <button type="button" className={row} onClick={onEdit}>
              <span className="w-5 text-center">✎</span> Editar frase
            </button>
          </>
        )}
        <button type="button" className={row} onClick={() => onAction({ op: "lock", locked: !idea.locked })}>
          <span className="w-5 text-center">{idea.locked ? "🔓" : "🔒"}</span> {idea.locked ? "Liberar" : "Fijar"}
        </button>
        <button type="button" className={row} onClick={onSelect}>
          <span className="w-5 text-center">{selected ? "○" : "✓"}</span>{" "}
          {selected ? "Quitar de la selección" : "Seleccionar para iterar varias"}
        </button>
        {!idea.locked && (
          <button type="button" className={`${row} text-accent`} disabled={!canRemove} onClick={() => onAction({ op: "remove_idea" })}>
            <span className="w-5 text-center">✕</span> Quitar idea
          </button>
        )}
        <button type="button" onClick={onClose} className="mt-1 h-12 w-full rounded-[12px] bg-chip text-[15px] font-semibold">
          Cerrar
        </button>
      </div>
    </div>,
    document.body,
  );
}
