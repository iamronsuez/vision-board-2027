// Edge Function `coach` — Nova's interview before the board exists (spec §7).
// Input:  { message, transcript: [{role, content}], areas?: string[] }
// Output: { reply, ready, ideas: [{area, title, affirmation, prompt, query}] }
// With `Accept: text/event-stream` the same output arrives as SSE: reply deltas, then `done`
// (see _shared/stream.ts). Nova's text is streamed with the Vercel AI SDK.
import { json, preflight } from "../_shared/cors.ts";
import { sseResponse, wantsStream, type Emit } from "../_shared/stream.ts";
import { getUser } from "../_shared/supabase.ts";
import { coachTurn, type ChatTurn, type OnReply } from "../_shared/nova.ts";
import { AREA_EN, AREAS, MAX_IDEAS } from "../_shared/types.ts";
import { Timing } from "../_shared/timing.ts";

const MAX_MESSAGE = 300;
const MAX_USER_TURNS = 12;
const FOLLOW_UP_TURNS = 2; // after this many user turns (beyond the first) Nova must be ready

type Body = { message?: unknown; transcript?: unknown; areas?: unknown };

function fallbackIdeas(areas: string[]) {
  return areas.map((area) => {
    const en = AREA_EN[area] ?? area;
    return {
      area,
      title: `Mi ${area.toLowerCase()} en 2027`,
      affirmation: `Hago crecer mi ${area.toLowerCase()} cada día`,
      prompt: `An inspiring, aspirational scene about ${en}, warm light, Santiago de Chile`,
      query: en,
    };
  });
}

Deno.serve((req) => {
  const early = preflight(req);
  if (early) return early;
  return wantsStream(req) ? sseResponse((onReply, emit) => handle(req, onReply, emit)) : handle(req);
});

type Seed = { area: string; title: string; affirmation: string; prompt: string; query: string };
const clean = (i: Seed): Seed => ({
  area: i.area.slice(0, 40),
  title: i.title.slice(0, 80),
  affirmation: i.affirmation.slice(0, 140),
  prompt: i.prompt.slice(0, 400),
  query: i.query.slice(0, 60),
});

async function handle(req: Request, onReply?: OnReply, emit?: Emit): Promise<Response> {
  try {
    const timing = new Timing("coach");
    const user = await getUser(req);
    if (!user) return json({ error: "Sesión inválida" }, 401);
    timing.mark("auth");

    const body = (await req.json().catch(() => ({}))) as Body;
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (message.length > MAX_MESSAGE) return json({ error: "Máximo 300 caracteres" }, 400);

    const areas = (Array.isArray(body.areas) ? body.areas : [])
      .filter((a): a is string => typeof a === "string" && (AREAS as readonly string[]).includes(a))
      .slice(0, 6);

    const transcript: ChatTurn[] = (Array.isArray(body.transcript) ? body.transcript : [])
      .filter(
        (t): t is ChatTurn =>
          !!t &&
          (t as ChatTurn).role !== undefined &&
          ["user", "assistant"].includes((t as ChatTurn).role) &&
          typeof (t as ChatTurn).content === "string",
      )
      .map((t) => ({ role: t.role, content: t.content.slice(0, 2000) }))
      .slice(-24);

    const userTurns = transcript.filter((t) => t.role === "user").length + (message ? 1 : 0);
    if (userTurns > MAX_USER_TURNS) return json({ error: "Llegamos al máximo de turnos con Nova" }, 429);
    if (!message && !areas.length) return json({ error: "Elige tus áreas o escríbele a Nova" }, 400);

    const mustBeReady = userTurns > FOLLOW_UP_TURNS;
    const instructions = [
      areas.length
        ? `Áreas elegidas (${areas.length}): ${areas.join(", ")}. Propón exactamente una idea por área, en ese orden.`
        : "Si aún no sabes las áreas, pregunta cuáles quiere (3 a 6) y devuelve ideas vacío.",
      "Siempre devuelve las ideas propuestas hasta ahora en `ideas` (la persona puede editarlas).",
      mustBeReady
        ? "Ya conversaron suficiente: ready=true y cierra invitando a crear el tablero."
        : "Si una pregunta corta haría las ideas más visuales, hazla (ready=false); si ya están claras, ready=true.",
      "La primera idea será la grande del collage: elige la más visual.",
    ].join("\n");

    const userContent = [
      `[Instrucciones del sistema]\n${instructions}`,
      message ? `Persona: ${message}` : "Persona: (eligió sus áreas con los chips)",
    ].join("\n\n");

    // Claude requires alternating turns starting with `user`.
    const history = transcript.length && transcript[0].role === "assistant"
      ? [{ role: "user" as const, content: "Hola Nova" }, ...transcript]
      : transcript;
    // While Claude writes, forward each idea as soon as the next one starts (= it is complete).
    let sentIdeas = 0;
    const onPartial = (partial: Record<string, unknown>) => {
      const list = Array.isArray(partial.ideas) ? (partial.ideas as Partial<Seed>[]) : [];
      const complete = list.slice(0, -1).filter(
        (i): i is Seed => !!i && ["area", "title", "affirmation", "prompt", "query"].every((k) => typeof (i as Record<string, unknown>)[k] === "string"),
      );
      if (complete.length > sentIdeas) {
        sentIdeas = complete.length;
        if (sentIdeas === 1) timing.mark("first_idea");
        emit?.({ type: "ideas", ideas: complete.slice(0, MAX_IDEAS).map(clean) });
      }
    };
    const out = await coachTurn(
      [...history, { role: "user", content: userContent }],
      onReply ? { onReply, onPartial, timing } : undefined,
    );
    timing.set("ideas", out?.ideas?.length ?? 0);
    timing.log();

    if (!out) {
      // Plan B (spec §7 Guardas): generic reply + template ideas; the UI shows the manual form.
      return json({
        reply: "Se me apagó la luz un segundo. Revisa estas ideas o escríbelas tú y creamos tu tablero.",
        ready: areas.length > 0,
        ideas: fallbackIdeas(areas),
        fallback: true,
      });
    }

    const ideas = out.ideas.slice(0, MAX_IDEAS).map(clean);
    return json({ reply: out.reply, ready: mustBeReady ? ideas.length > 0 : out.ready, ideas });
  } catch (err) {
    console.error("coach failed", err);
    return json({ error: err instanceof Error ? err.message : "Error inesperado" }, 500);
  }
}
