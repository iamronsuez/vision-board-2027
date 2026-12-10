"use client";

import { useEffect, useState } from "react";
import { MODIFIERS, type Idea } from "@/lib/board";

const UTM = "utm_source=vision_board&utm_medium=referral";
const withUtm = (url: string) => `${url}${url.includes("?") ? "&" : "?"}${UTM}`;

export type IdeaAction =
  | { op: "regenerate" }
  | { op: "restyle"; modifier: string }
  | { op: "swap_photo" }
  | { op: "edit_affirmation"; text: string }
  | { op: "lock"; locked: boolean }
  | { op: "remove_idea" };

export function PhotoCredit({ idea, className = "" }: { idea: Idea; className?: string }) {
  const p = idea.photo;
  if (!p?.url || !p.credit) return null;
  if (p.source === "unsplash") {
    return (
      <p className={`text-xs leading-4 text-ink-muted ${className}`}>
        Foto de{" "}
        <a href={withUtm(p.credit_url ?? "https://unsplash.com")} target="_blank" rel="noreferrer" className="underline">
          {p.credit}
        </a>{" "}
        en{" "}
        <a href={withUtm("https://unsplash.com")} target="_blank" rel="noreferrer" className="underline">
          Unsplash
        </a>
      </p>
    );
  }
  return (
    <p className={`text-xs leading-4 text-ink-muted ${className}`}>
      Foto:{" "}
      <a href={p.credit_url ?? "#"} target="_blank" rel="noreferrer" className="underline">
        {p.credit}
      </a>
      {p.license ? ` · ${p.license}` : ""}
    </p>
  );
}

export function IdeaCard({
  idea,
  big,
  owner,
  selected,
  generating,
  onToggleSelect,
  onAction,
  canRemove = true,
}: {
  canRemove?: boolean;
  idea: Idea;
  big: boolean;
  owner: boolean;
  selected: boolean;
  generating: boolean;
  onToggleSelect: () => void;
  onAction: (a: IdeaAction) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(idea.affirmation);
  const [flash, setFlash] = useState(idea.changed);

  useEffect(() => setText(idea.affirmation), [idea.affirmation]);
  // Changed ideas keep the mostaza ring for a few seconds after arriving.
  useEffect(() => {
    if (!idea.changed) return setFlash(false);
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 6000);
    return () => clearTimeout(t);
  }, [idea.changed, idea.image?.url, idea.photo?.url, idea.affirmation]);

  const ring = selected
    ? "outline outline-[3px] outline-offset-2 outline-terracota"
    : flash
      ? "outline outline-[3px] outline-offset-2 outline-mostaza"
      : "";

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-vb-md bg-surface-raised shadow-card transition-[outline-color] ${ring} ${
        big ? "col-span-2 md:row-span-2" : ""
      }`}
    >
      <div className={`relative w-full overflow-hidden bg-terracota-soft ${big ? "aspect-[4/3] md:flex-1" : "aspect-[4/3]"}`}>
        {idea.image?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={idea.image.url} alt={idea.title} className="absolute inset-0 h-full w-full object-cover" />
        )}
        {idea.photo?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={idea.photo.url}
            alt={`Foto: ${idea.photo.query}`}
            className={`absolute bottom-2 right-2 rounded-vb-sm border-2 border-surface-raised object-cover shadow-card ${
              big ? "h-24 w-32 md:h-32 md:w-44" : "h-14 w-20"
            }`}
          />
        )}
        {generating && !idea.locked && <div className="vb-shimmer absolute inset-0" />}

        <span className="absolute left-2 top-2 rounded-pill bg-[rgba(22,17,13,0.78)] px-2 py-0.5 text-[11px] font-medium text-wall-on">
          {idea.area}
        </span>
        {idea.locked && (
          <span className="absolute right-2 top-2 rounded-pill bg-wall-on px-2 py-0.5 text-[11px] font-medium text-wall">
            🔒 Fijada
          </span>
        )}
        {owner && !idea.locked && (
          <label className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-pill bg-[rgba(22,17,13,0.78)]">
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              aria-label={`Seleccionar ${idea.area}`}
              className="h-4 w-4 accent-[var(--terracota)]"
            />
          </label>
        )}
        {owner && idea.locked && (
          <label className="absolute right-2 top-9 flex h-7 w-7 cursor-pointer items-center justify-center rounded-pill bg-[rgba(22,17,13,0.78)]">
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              aria-label={`Seleccionar ${idea.area}`}
              className="h-4 w-4 accent-[var(--terracota)]"
            />
          </label>
        )}
      </div>

      <div className="flex flex-col gap-1 p-3">
        {editing ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (t && t !== idea.affirmation) onAction({ op: "edit_affirmation", text: t });
              setEditing(false);
            }}
          >
            <input
              autoFocus
              value={text}
              maxLength={120}
              onChange={(e) => setText(e.target.value)}
              className="min-w-0 flex-1 rounded-vb-sm border border-line bg-surface px-2 font-display text-base"
            />
            <button className="rounded-pill border border-line px-3 text-sm">Guardar</button>
          </form>
        ) : (
          <p className={`font-display ${big ? "text-2xl leading-8" : "text-lg leading-6"}`}>{idea.affirmation}</p>
        )}
        <PhotoCredit idea={idea} />

        {owner && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            <ActionBtn compact={!big} icon="↻" label="Regenerar" disabled={idea.locked} onClick={() => onAction({ op: "regenerate" })} />
            <div className="relative">
              <ActionBtn compact={!big} icon="✦" label="Estilo" disabled={idea.locked} onClick={() => setMenu((m) => !m)} />
              {menu && (
                <div className="absolute bottom-full left-0 z-20 mb-1 flex w-56 flex-wrap gap-1.5 rounded-vb-md border border-line bg-surface-raised p-2 shadow-card">
                  {Object.keys(MODIFIERS).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMenu(false);
                        onAction({ op: "restyle", modifier: m });
                      }}
                      className={`rounded-pill border px-2.5 py-1 text-xs ${
                        idea.image?.style?.includes(MODIFIERS[m])
                          ? "border-terracota bg-terracota-soft"
                          : "border-line"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <ActionBtn compact={!big} icon="⇄" label="Otra foto" disabled={idea.locked} onClick={() => onAction({ op: "swap_photo" })} />
            <ActionBtn compact={!big} icon="✎" label="Editar frase" disabled={idea.locked} onClick={() => setEditing(true)} />
            <ActionBtn
              compact={!big}
              icon={idea.locked ? "🔓" : "🔒"}
              label={idea.locked ? "Liberar" : "Fijar"}
              active={idea.locked}
              onClick={() => onAction({ op: "lock", locked: !idea.locked })}
            />
            <ActionBtn compact={!big} icon="✕" label="Quitar" disabled={idea.locked || !canRemove} onClick={() => onAction({ op: "remove_idea" })} />
          </div>
        )}
      </div>
    </article>
  );
}

function ActionBtn({
  icon,
  label,
  compact,
  onClick,
  disabled,
  active,
}: {
  icon: string;
  label: string;
  compact?: boolean;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`h-7 min-w-7 rounded-pill border px-2 text-xs font-medium disabled:opacity-35 ${
        active ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink hover:border-ink-muted"
      }`}
    >
      {icon}
      <span className={compact ? "hidden md:inline" : ""}> {label}</span>
    </button>
  );
}
