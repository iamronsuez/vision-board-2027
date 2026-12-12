"use client";

import { useState } from "react";
import { MAX_CHECKINS, achievedIds, type Checkin, type Idea } from "@/lib/board";
import { iterate, type BoardVersion } from "@/lib/functions";
import { pickImage, uploadPhoto } from "@/lib/upload";
import { VImage } from "@/components/ui/v-image";

const YEAR = 2027;
const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1] ?? m} ${m.slice(0, 4)}`;
function defaultMonth() {
  const d = new Date();
  return d.getFullYear() === YEAR ? `${YEAR}-${String(d.getMonth() + 1).padStart(2, "0")}` : `${YEAR}-01`;
}

type Props = {
  boardId: string;
  ideas: Idea[];
  checkins: Checkin[];
  owner: boolean;
  editable: boolean;
  onVersion: (v: BoardVersion) => void;
};

/**
 * "Mi 2027": progress during the year. Notes by month, optionally about one idea, optionally
 * marking it achieved (✓ on the board, the wall and the print), optionally with a photo.
 */
export function YearSection({ boardId, ideas, checkins, owner, editable, onVersion }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(defaultMonth);
  const [ideaId, setIdeaId] = useState("");
  const [text, setText] = useState("");
  const [done, setDone] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!owner && !checkins.length) return null;

  const achieved = achievedIds(checkins, ideas);
  const byId = new Map(ideas.map((i) => [i.idea_id, i]));
  const months = [...new Set(checkins.map((c) => c.month))].sort().reverse();
  const canEdit = owner && editable && !status;
  const canSave = canEdit && (text.trim() || file || (done && ideaId));

  async function save() {
    setError(null);
    try {
      let path: string | undefined;
      if (file) {
        setStatus("Subiendo foto…");
        path = await uploadPhoto(file);
      }
      setStatus("Guardando…");
      const res = await iterate({
        board_id: boardId,
        op: "checkin",
        args: { action: "add", month, text: text.trim(), idea_id: ideaId || null, done: done && !!ideaId, path },
      });
      if (res?.version) onVersion(res.version);
      setText("");
      setDone(false);
      setFile(null);
      setIdeaId("");
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStatus(null);
    }
  }

  async function remove(checkin_id: string) {
    setError(null);
    setStatus("Quitando…");
    try {
      const res = await iterate({ board_id: boardId, op: "checkin", args: { action: "remove", checkin_id } });
      if (res?.version) onVersion(res.version);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStatus(null);
    }
  }

  const pct = ideas.length ? Math.round((achieved.size / ideas.length) * 100) : 0;

  return (
    <section className="mt-6 rounded-panel bg-surface-soft p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold">Mi {YEAR} · cómo voy</h2>
          <p className="text-sm text-ink-muted">
            {achieved.size} de {ideas.length} {ideas.length === 1 ? "idea lograda" : "ideas logradas"}
            {checkins.length > 0 && ` · ${checkins.length} ${checkins.length === 1 ? "avance" : "avances"}`}
          </p>
        </div>
        {owner && !open && checkins.length < MAX_CHECKINS && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            disabled={!canEdit}
            className="h-10 rounded-pill bg-accent px-4 text-sm font-semibold text-accent-on disabled:opacity-50"
          >
            + Anotar un avance
          </button>
        )}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-chip" aria-hidden>
        <div className="h-full rounded-full bg-[#2F7D4F] transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      {error && <p className="mt-3 rounded-[12px] bg-accent-soft px-3 py-2 text-sm">{error}</p>}

      {owner && open && (
        <form
          className="mt-4 flex flex-col gap-2.5 rounded-[14px] border border-line bg-bg p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) save();
          }}
        >
          <div className="flex flex-wrap gap-2">
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-10 rounded-[10px] border border-line bg-bg px-2.5 text-sm"
              aria-label="Mes"
            >
              {MONTHS.map((m, k) => {
                const v = `${YEAR}-${String(k + 1).padStart(2, "0")}`;
                return (
                  <option key={v} value={v}>
                    {m} {YEAR}
                  </option>
                );
              })}
            </select>
            <select
              value={ideaId}
              onChange={(e) => {
                setIdeaId(e.target.value);
                if (!e.target.value) setDone(false);
              }}
              className="h-10 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-2.5 text-sm"
              aria-label="Idea"
            >
              <option value="">Sobre todo el tablero</option>
              {ideas.map((i) => (
                <option key={i.idea_id} value={i.idea_id}>
                  {i.area} · {i.title}
                  {achieved.has(i.idea_id) ? " ✓" : ""}
                </option>
              ))}
            </select>
          </div>
          <textarea
            value={text}
            maxLength={200}
            rows={2}
            onChange={(e) => setText(e.target.value)}
            placeholder="¿Qué avanzaste? Ej.: corrí mi primera 10K"
            className="rounded-[10px] border border-line bg-bg px-3 py-2 text-[15px] outline-none focus:border-accent"
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className={`flex items-center gap-2 text-sm font-medium ${ideaId ? "" : "opacity-40"}`}>
              <input type="checkbox" checked={done} disabled={!ideaId} onChange={(e) => setDone(e.target.checked)} />
              ¡La logré! ✓
            </label>
            <button
              type="button"
              onClick={() => pickImage().then((f) => f && setFile(f))}
              className="h-9 rounded-pill bg-chip px-3 text-sm font-semibold"
            >
              {file ? `📷 ${file.name.slice(0, 18)}` : "📷 Foto (opcional)"}
            </button>
            {file && (
              <button type="button" onClick={() => setFile(null)} className="text-xs text-ink-muted">
                quitar foto
              </button>
            )}
            <span className="flex-1" />
            <button type="button" onClick={() => setOpen(false)} className="h-9 px-2 text-sm text-ink-muted">
              Cancelar
            </button>
            <button
              disabled={!canSave}
              className="h-9 rounded-pill bg-accent px-4 text-sm font-semibold text-accent-on disabled:opacity-40"
            >
              {status ?? "Guardar"}
            </button>
          </div>
        </form>
      )}

      {months.length === 0 ? (
        owner &&
        !open && (
          <p className="mt-3 text-sm text-ink-muted">
            Durante el año, anota lo que vas logrando: una frase, una foto, o marca una idea como lograda.
          </p>
        )
      ) : (
        <ol className="mt-4 flex flex-col gap-4">
          {months.map((m) => (
            <li key={m}>
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">{monthLabel(m)}</h3>
              <ul className="flex flex-col gap-2">
                {checkins
                  .filter((c) => c.month === m)
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
                  .map((c) => {
                    const idea = c.idea_id ? byId.get(c.idea_id) : undefined;
                    return (
                      <li key={c.checkin_id} className="group flex gap-3 rounded-[14px] bg-bg p-2.5">
                        {c.photo && (
                          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[10px] bg-chip">
                            <VImage src={c.photo} alt={c.text || "Foto del avance"} sizes="80px" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {c.done && (
                              <span className="rounded-full bg-[#2F7D4F] px-2 py-0.5 text-[11px] font-semibold text-white">
                                ✓ Lograda
                              </span>
                            )}
                            {idea && (
                              <span className="text-xs font-semibold text-accent">
                                {idea.area} · {idea.title}
                              </span>
                            )}
                          </div>
                          {c.text && <p className="mt-0.5 font-hand text-[21px] leading-6">{c.text}</p>}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            aria-label="Quitar este avance"
                            onClick={() => remove(c.checkin_id)}
                            className="h-7 w-7 shrink-0 rounded-full text-sm text-ink-muted opacity-0 hover:bg-chip group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                          >
                            ✕
                          </button>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
