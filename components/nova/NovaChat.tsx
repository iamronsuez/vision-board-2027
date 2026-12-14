"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AREAS, type IdeaSeed } from "@/lib/board";
import { coachStream, ensureSession } from "@/lib/functions";
import { defaultIdea } from "./defaults";
import { createBoard } from "./create-board";
import { ManualForm } from "./ManualForm";

type Msg = { role: "user" | "assistant"; content: string };
type Step = "areas" | "chat" | "review";

const MAX_MSG = 300;

/** `eventId`: the board is made inside that event and shows on its wall. */
export function NovaChat({ eventId = null }: { eventId?: string | null } = {}) {
  const router = useRouter();
  const [mode, setMode] = useState<"nova" | "manual">("nova");
  const [step, setStep] = useState<Step>("areas");
  const [name, setName] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [transcript, setTranscript] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [ideas, setIdeas] = useState<IdeaSeed[]>([]);
  const [incoming, setIncoming] = useState<IdeaSeed[]>([]); // ideas Nova has finished writing (while busy)
  const [busy, setBusy] = useState(false); // waiting on Nova
  const [creating, setCreating] = useState(false);
  const [live, setLive] = useState(""); // Nova's reply as it streams in
  const [error, setError] = useState<string | null>(null);
  const [slow, setSlow] = useState(0); // 0 = ok, 1 = taking a while, 2 = offer to continue without Nova
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<(() => void) | null>(null);

  // While Nova hasn't produced a token, escalate feedback so the chat never feels frozen.
  useEffect(() => {
    if (!busy || live) {
      setSlow(0);
      return;
    }
    const a = setTimeout(() => setSlow(1), 8000);
    const b = setTimeout(() => setSlow(2), 18000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [busy, live]);

  useEffect(() => {
    ensureSession().catch((e) => setError(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript, step, busy, live]);

  function toggleArea(a: string) {
    setAreas((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : prev.length >= 6 ? prev : [...prev, a],
    );
  }

  function fallbackToDefaults(msg: string) {
    setIdeas(areas.map(defaultIdea));
    setTranscript((t) => [...t, { role: "assistant", content: msg }]);
    setStep("review");
  }

  async function talk(message: string, history: Msg[]) {
    setBusy(true);
    setError(null);
    const next = [...history, { role: "user" as const, content: message }];
    setTranscript(next);
    setStep((st) => (st === "areas" ? "chat" : st));
    setLive("");
    let bailed = false;
    const bail = new Promise<never>((_, rej) => {
      abortRef.current = () => {
        bailed = true;
        rej(new Error("bail"));
      };
    });
    try {
      // The server gives Claude 12 s to start answering and 30 s in total (AI SDK timeouts).
      const res = await Promise.race([
        coachStream(
          { message, transcript: history, areas },
          (delta) => {
            if (!bailed) setLive((t) => t + delta);
          },
          (partial) => {
            if (!bailed) setIncoming(partial);
          },
        ),
        bail,
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 35000)),
      ]);
      if (res.fallback) {
        // Claude unavailable → plan B: editable ideas per area.
        fallbackToDefaults("Te propongo una idea por área. Edita las frases a tu gusto y creamos tu tablero.");
        return;
      }
      setTranscript([...next, { role: "assistant" as const, content: res.reply }]);
      if (res.ideas?.length) {
        // Show Nova's proposal right away; further chat is optional refinement.
        setIdeas(res.ideas);
        setStep("review");
      } else {
        const userTurns = next.filter((m) => m.role === "user").length;
        if (userTurns >= 3) fallbackToDefaults("¡Listo! Te propongo estas ideas; edítalas a tu gusto.");
        else setStep("chat");
      }
    } catch {
      // Network/timeout/bail: keep the flow alive with area defaults the person can edit.
      if (ideas.length) setStep("review");
      else fallbackToDefaults("Te propongo una idea por área. Edita las frases a tu gusto y creamos tu tablero.");
    } finally {
      abortRef.current = null;
      setBusy(false);
      setLive("");
      setIncoming([]);
    }
  }

  async function startChat() {
    if (areas.length < 3 || !name.trim()) return;
    await talk(`Me llamo ${name.trim()}. Quiero soñar con: ${areas.join(", ")}.`, []);
  }

  async function send() {
    const msg = input.trim().slice(0, MAX_MSG);
    if (!msg || busy) return;
    setInput("");
    await talk(msg, transcript);
  }

  async function create(seeds: IdeaSeed[], displayName: string, t: Msg[] = transcript) {
    setCreating(true);
    setError(null);
    try {
      const { boardId } = await createBoard({ displayName, ideas: seeds, transcript: t, eventId });
      router.push(`/board/${boardId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setCreating(false);
    }
  }

  if (mode === "manual") {
    return (
      <ManualForm
        busy={creating}
        error={error}
        onBack={() => setMode("nova")}
        onSubmit={(displayName, seeds) => create(seeds, displayName, [])}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <NovaHeader />

      <Bubble from="assistant">
        ¡Hola! Soy Nova ✦ Un vision board junta varias ideas para tu 2027. ¿Qué áreas de tu vida quieres soñar? Elige de tres a seis.
      </Bubble>

      {step === "areas" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {AREAS.map((a) => (
              <Chip key={a} on={areas.includes(a)} onClick={() => toggleArea(a)}>
                {a}
              </Chip>
            ))}
          </div>
          <label className="flex flex-col gap-1 text-sm text-ink-muted">
            ¿Cómo te llamas? (aparece en el muro)
            <input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tu nombre"
              className="h-11 rounded-[14px] border border-line bg-bg px-3.5 text-base text-ink outline-none focus:border-accent"
            />
          </label>
          <button
            type="button"
            disabled={areas.length < 3 || !name.trim() || busy}
            onClick={startChat}
            className="h-11 self-start rounded-pill bg-accent px-5 font-semibold text-accent-on disabled:opacity-40"
          >
            {`Continuar con ${areas.length} ${areas.length === 1 ? "área" : "áreas"}`}
          </button>
        </div>
      )}

      {step !== "areas" &&
        transcript.map((m, i) => (
          <Bubble key={i} from={m.role}>
            {m.content}
          </Bubble>
        ))}

      {busy && (live ? <Bubble from="assistant">{live}<Caret /></Bubble> : <Typing />)}

      {busy && live && (
        <IdeasArriving ideas={incoming} total={Math.max(areas.length, incoming.length + 1)} />
      )}

      {busy && !live && slow > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <span>{slow === 1 ? "Nova está tardando un poco más de lo normal…" : "Nova sigue pensando."}</span>
          {slow === 2 && (
            <button
              type="button"
              onClick={() => abortRef.current?.()}
              className="font-medium text-accent underline-offset-4 hover:underline"
            >
              Seguir sin esperar
            </button>
          )}
        </div>
      )}

      {step === "review" && !busy && (
        <div className="mt-1 flex flex-col gap-2.5">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
            Tus ideas · toca una frase para editarla
          </p>
          {ideas.map((idea, i) => (
            <label key={i} className="flex flex-col gap-1 rounded-card bg-surface-soft px-3.5 py-3 focus-within:ring-2 focus-within:ring-accent-soft">
              <span className="text-xs font-medium text-ink-muted">{idea.area}</span>
              <textarea
                value={idea.affirmation}
                maxLength={120}
                rows={Math.max(1, Math.ceil(idea.affirmation.length / 34))}
                onChange={(e) =>
                  setIdeas((prev) => prev.map((x, j) => (j === i ? { ...x, affirmation: e.target.value } : x)))
                }
                className="w-full resize-none bg-transparent text-[15px] font-semibold leading-[21px] text-ink outline-none"
              />
            </label>
          ))}
          <button
            type="button"
            disabled={creating || ideas.length === 0}
            onClick={() => create(ideas, name || "Anónimo")}
            className="mt-1 h-12 rounded-pill bg-accent px-5 font-semibold text-accent-on disabled:opacity-40 sm:self-start"
          >
            {creating ? "Creando tu tablero…" : `Crear mi tablero con ${ideas.length} ideas`}
          </button>
        </div>
      )}

      {(step === "chat" || step === "review") && (
        <form
          className="mt-1 flex flex-col gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {step === "review" && !busy && (
            <span className="text-xs text-ink-muted">¿Quieres ajustar algo? Pídeselo a Nova (opcional)</span>
          )}
          <div className="flex gap-2">
            <input
              value={input}
              maxLength={MAX_MSG}
              disabled={busy || creating}
              onChange={(e) => setInput(e.target.value)}
              placeholder={busy ? "Nova está escribiendo…" : step === "review" ? "Ej.: el viaje a Chiloé con mi perro" : "Escribe aquí…"}
              className="h-11 min-w-0 flex-1 rounded-[14px] border border-line bg-bg px-3.5 text-ink outline-none focus:border-accent disabled:bg-surface-soft"
            />
            <button
              disabled={busy || !input.trim()}
              className={`h-11 rounded-pill px-5 font-semibold disabled:opacity-40 ${
                step === "review" ? "bg-chip text-ink" : "bg-accent text-accent-on"
              }`}
            >
              Enviar
            </button>
          </div>
        </form>
      )}

      {error && <p className="text-sm text-accent">{error}</p>}

      <button
        type="button"
        onClick={() => setMode("manual")}
        className="mt-1 self-start text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
      >
        Prefiero escribir mis ideas
      </button>
      <div ref={endRef} />
    </div>
  );
}

function Typing() {
  return (
    <div
      aria-label="Nova está escribiendo"
      className="flex w-fit items-center gap-1.5 rounded-[22px] rounded-bl-[6px] bg-accent-soft px-4 py-4"
    >
      {[0, 150, 300].map((d) => (
        <span
          key={d}
          className="h-2 w-2 animate-bounce rounded-full bg-accent opacity-70"
          style={{ animationDelay: `${d}ms` }}
        />
      ))}
    </div>
  );
}

function Caret() {
  return <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-accent" />;
}

export function NovaHeader() {
  return (
    <div className="mb-2 flex items-center gap-3">
      <div className="grid h-10 w-10 place-items-center rounded-pill bg-accent text-lg font-semibold text-accent-on">
        N
      </div>
      <div className="leading-tight">
        <b className="block font-semibold">Nova</b>
        <small className="text-xs text-ink-muted">Ilumina tus metas</small>
      </div>
    </div>
  );
}

export function Bubble({ from, children }: { from: "user" | "assistant"; children: React.ReactNode }) {
  return from === "assistant" ? (
    <div className="max-w-[85%] animate-in fade-in slide-in-from-bottom-1 rounded-[22px] rounded-bl-[6px] bg-accent-soft px-4 py-3 text-[15px] leading-[22px]">
      {children}
    </div>
  ) : (
    <div className="ml-auto max-w-[85%] animate-in fade-in slide-in-from-bottom-1 rounded-[22px] rounded-br-[6px] border border-line bg-bg px-4 py-3 text-[15px] leading-[22px]">
      {children}
    </div>
  );
}

export function Chip({
  on,
  onClick,
  children,
  disabled,
}: {
  on?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex h-9 items-center whitespace-nowrap rounded-pill px-3.5 text-sm font-medium transition-colors disabled:opacity-40 ${
        on ? "bg-accent-soft text-accent" : "bg-chip text-ink hover:bg-accent-soft"
      }`}
    >
      {children}
    </button>
  );
}

/** While Nova writes, finished ideas drop in one by one; the rest show as placeholders. */
function IdeasArriving({ ideas, total }: { ideas: IdeaSeed[]; total: number }) {
  return (
    <div className="mt-1 flex flex-col gap-2" aria-live="polite">
      <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
        {ideas.length === 0 ? "Nova está escribiendo tus ideas…" : `Nova escribió ${ideas.length} de ${total} ideas…`}
      </p>
      {ideas.map((idea, i) => (
        <div key={i} className="vb-arrive rounded-card bg-surface-soft px-3.5 py-3">
          <span className="text-xs font-medium text-ink-muted">{idea.area}</span>
          <p className="text-[15px] font-semibold leading-[21px] text-ink">{idea.affirmation}</p>
        </div>
      ))}
      {Array.from({ length: Math.max(0, total - ideas.length) }).map((_, i) => (
        <div key={`p${i}`} className="relative h-[62px] overflow-hidden rounded-card bg-surface-soft">
          <div className="vb-shimmer absolute inset-0" />
          <div className="absolute left-3.5 top-3.5 h-2.5 w-16 rounded-full bg-line" />
          <div className="absolute left-3.5 top-8 h-3 w-3/5 rounded-full bg-line" />
        </div>
      ))}
    </div>
  );
}
