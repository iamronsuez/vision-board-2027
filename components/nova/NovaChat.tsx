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

export function NovaChat() {
  const router = useRouter();
  const [mode, setMode] = useState<"nova" | "manual">("nova");
  const [step, setStep] = useState<Step>("areas");
  const [name, setName] = useState("");
  const [areas, setAreas] = useState<string[]>([]);
  const [transcript, setTranscript] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [ideas, setIdeas] = useState<IdeaSeed[]>([]);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(""); // Nova's reply as it streams in
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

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
    setLive("");
    try {
      // The server gives Claude 12 s to start answering and 30 s in total (AI SDK timeouts).
      const res = await Promise.race([
        coachStream({ message, transcript: history, areas }, (delta) => setLive((t) => t + delta)),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 35000)),
      ]);
      if (res.fallback) {
        // Claude unavailable → plan B: manual form.
        setMode("manual");
        return;
      }
      const withReply = [...next, { role: "assistant" as const, content: res.reply }];
      setTranscript(withReply);
      if (res.ready && res.ideas?.length) {
        setIdeas(res.ideas);
        setStep("review");
      } else {
        // Max 2 follow-up turns, then we move on with what we have.
        const userTurns = withReply.filter((m) => m.role === "user").length;
        if (userTurns >= 3) fallbackToDefaults("¡Listo! Te propongo estas ideas; edítalas a tu gusto.");
        else setStep("chat");
      }
    } catch {
      // Network/timeout: keep the flow alive with area defaults the person can edit.
      fallbackToDefaults("Te propongo una idea por área. Edita las frases a tu gusto y creamos tu tablero.");
    } finally {
      setBusy(false);
      setLive("");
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
    setBusy(true);
    setError(null);
    try {
      const { boardId } = await createBoard({ displayName, ideas: seeds, transcript: t });
      router.push(`/board/${boardId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  if (mode === "manual") {
    return (
      <ManualForm
        busy={busy}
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
            {busy ? "Nova está pensando…" : `Continuar con ${areas.length} ${areas.length === 1 ? "área" : "áreas"}`}
          </button>
        </div>
      )}

      {step !== "areas" &&
        transcript.map((m, i) => (
          <Bubble key={i} from={m.role}>
            {m.content}
          </Bubble>
        ))}

      {busy && (step !== "areas" || live) && <Bubble from="assistant">{live || "…"}</Bubble>}

      {step === "chat" && (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={input}
            maxLength={MAX_MSG}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribe aquí…"
            className="h-11 min-w-0 flex-1 rounded-[14px] border border-line bg-bg px-3.5 text-ink outline-none focus:border-accent"
          />
          <button
            disabled={busy || !input.trim()}
            className="h-11 rounded-pill bg-accent px-5 font-semibold text-accent-on disabled:opacity-40"
          >
            Enviar
          </button>
        </form>
      )}

      {step === "review" && (
        <div className="mt-2 flex flex-col gap-3">
          {ideas.map((idea, i) => (
            <label key={i} className="flex flex-col gap-1 rounded-card bg-surface-soft px-3.5 py-3">
              <span className="text-xs font-medium text-ink-muted">{idea.area}</span>
              <input
                value={idea.affirmation}
                maxLength={120}
                onChange={(e) =>
                  setIdeas((prev) => prev.map((x, j) => (j === i ? { ...x, affirmation: e.target.value } : x)))
                }
                className="w-full bg-transparent text-[15px] font-semibold text-ink outline-none"
              />
            </label>
          ))}
          <button
            type="button"
            disabled={busy || ideas.length === 0}
            onClick={() => create(ideas, name || "Anónimo")}
            className="h-11 self-start rounded-pill bg-accent px-5 font-semibold text-accent-on disabled:opacity-40"
          >
            {busy ? "Creando tu tablero…" : "Crear mi tablero"}
          </button>
        </div>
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
