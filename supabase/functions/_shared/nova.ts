// Nova — Claude calls for the coach interview, the `nova` plan and `add_idea` completion (spec §7).
import Anthropic from "npm:@anthropic-ai/sdk@1.19.0";
import { betaZodOutputFormat } from "npm:@anthropic-ai/sdk@1.19.0/helpers/beta/zod";
import { z } from "npm:zod@4";
import { Output, streamText } from "npm:ai@7.1.4";
import { createAnthropic } from "npm:@ai-sdk/anthropic@4.0.119";
import type { Idea } from "./types.ts";
import type { Timing } from "./timing.ts";

// Sonnet 5.5 with thinking off (`between_tools` is its lowest setting) and low effort:
// Nova's turns are short structured outputs, so speed matters more than depth here.
const MODEL = "claude-sonnet-5-5";
const TIMEOUT_MS = 12_000;

export const SYSTEM_PROMPT = `Eres Nova, una guía cálida y cercana que ayuda a personas en Santiago a imaginar sus ideas para 2027 y a iterar su vision board. Responde en español de Chile, tuteando, con entusiasmo y en máximo dos frases. Sin emojis ni signos de exclamación dobles. Cambia solo lo que la persona pide; las piezas fijadas no se tocan en cambios generales, pero sí cuando la persona las nombra. Las afirmaciones van en presente y primera persona ("Cruzo la meta de mi primera maratón"). Los prompts de imagen van en inglés, visuales, sin texto, marcas ni personas reales (salvo la propia persona cuando su foto es la referencia). Las búsquedas de fotos (query) van en inglés, de 2 a 4 palabras concretas. Si la meta es dañina o trata de otra persona sin su consentimiento, redirígela con cortesía.`;

const IdeaSeedSchema = z.object({
  area: z.string().describe("Una de: Salud, Viajes, Carrera, Amor y familia, Aprendizaje, Hogar, Creatividad, Finanzas"),
  title: z.string().describe("La meta, corta (máx. 60 caracteres)"),
  affirmation: z.string().describe("Afirmación en presente y primera persona (máx. 90 caracteres)"),
  prompt: z.string().describe("Prompt de imagen en inglés, visual, sin texto ni personas reales, máx. 25 palabras"),
  query: z.string().describe("Búsqueda de foto en inglés, 2 a 4 palabras"),
});
export type IdeaSeedOut = z.infer<typeof IdeaSeedSchema>;

export const CoachReplySchema = z.object({
  reply: z.string().describe("Máximo dos frases, tuteando"),
  ready: z.boolean().describe("true cuando las ideas están listas para crear el tablero"),
  ideas: z.array(IdeaSeedSchema).describe("Una idea por área elegida"),
});
export type CoachReplyOut = z.infer<typeof CoachReplySchema>;

export const NovaPlanSchema = z.object({
  reply: z.string().describe("Máximo dos frases, tuteando"),
  label: z.string().describe("Etiqueta corta para la línea de tiempo, máx. 30 caracteres, p. ej. 'Nova: más luz'"),
  changes: z.array(
    z.object({
      idea_id: z.string(),
      prompt: z.string().nullable().describe("Nuevo prompt (inglés, máx. 25 palabras) SOLO si cambia lo que se ve; para cambios de luz, color, ambiente o técnica usa style_add y deja null"),
      style_add: z.array(z.string()).describe("Estilos a añadir. Preferir: más cálido, acuarela, cinematográfico, minimalista, vibrante, nocturno"),
      style_remove: z.array(z.string()).describe("Estilos actuales de la idea que ya no calzan con el pedido (p. ej. quitar 'nocturno' si pide amanecer)"),
      regenerate: z.boolean().describe("Regenerar la imagen aunque el prompt no cambie"),
      swap_photo: z.boolean().describe("Buscar otra foto real"),
      affirmation: z.string().nullable().describe("Nueva afirmación, o null si no cambia"),
      use_owner_photo: z
        .boolean()
        .nullable()
        .describe("true si la persona pide aparecer ELLA MISMA en esta imagen (ponme, conmigo, que sea yo) y la idea tiene has_owner_photo=true; false si pide quitarse; null si no aplica"),
    }),
  ),
  add_ideas: z.array(IdeaSeedSchema),
  remove_idea_ids: z.array(z.string()),
});
export type NovaPlan = z.infer<typeof NovaPlanSchema>;

export type ChatTurn = { role: "user" | "assistant"; content: string };

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  client ??= new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  return client;
}

/**
 * One structured call to Claude. Returns null on refusal, unparsable output, timeout or
 * API error — callers fall back to the plain chips/buttons (spec §7 "Guardas").
 * Server-side refusal fallbacks are enabled (beta server-side-fallback-2026-07-01, "default").
 */
async function ask<T extends z.ZodType>(
  schema: T,
  messages: ChatTurn[],
  maxTokens = 2000,
): Promise<z.infer<T> | null> {
  try {
    const res = await anthropic().beta.messages.parse(
      {
        model: MODEL,
        max_tokens: maxTokens,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        // deno-lint-ignore no-explicit-any
        thinking: { type: "between_tools" } as any,
        output_config: { effort: "low", format: betaZodOutputFormat(schema) },
        system: SYSTEM_PROMPT,
        messages,
      },
      { timeout: TIMEOUT_MS, maxRetries: 0 },
    );
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return res.parsed_output as z.infer<T>;
  } catch (err) {
    console.error("nova: claude call failed", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Streams Nova's `reply` text as it is generated (deltas only). */
export type OnReply = (delta: string) => void;

const FIRST_CHUNK_MS = 12_000; // spec §7: plan B if Claude hasn't started answering in 12 s
const STREAM_TOTAL_MS = 30_000; // once text is flowing the person sees progress; hard cap

let provider: ReturnType<typeof createAnthropic> | null = null;
function aiAnthropic() {
  provider ??= createAnthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  return provider;
}

/**
 * Streaming variant of `ask` built on the Vercel AI SDK (`streamText` + `Output.object`).
 * `reply` is the first field of every schema, so it streams before the rest of the object;
 * each new piece of `reply` is passed to `onReply`. Returns the validated object, or null on
 * refusal / timeout / invalid output (same plan B as `ask`).
 */
export type StreamOpts = {
  onReply: OnReply;
  /** Every partial object as it grows (e.g. to forward finished ideas before the rest is written). */
  onPartial?: (partial: Record<string, unknown>) => void;
  timing?: Timing;
};

async function askStream<T extends z.ZodObject<{ reply: z.ZodString }>>(
  schema: T,
  messages: ChatTurn[],
  { onReply, onPartial, timing }: StreamOpts,
  maxTokens = 2000,
): Promise<z.infer<T> | null> {
  try {
    timing?.mark("llm_start");
    const result = streamText({
      model: aiAnthropic()(MODEL),
      system: SYSTEM_PROMPT,
      messages,
      maxOutputTokens: maxTokens,
      output: Output.object({ schema }),
      providerOptions: {
        anthropic: {
          effort: "low",
          thinking: { type: "between_tools" },
          structuredOutputMode: "outputFormat",
          fallbacks: "default",
        },
      },
      timeout: { firstChunkMs: FIRST_CHUNK_MS, totalMs: STREAM_TOTAL_MS },
      maxRetries: 0,
      onError: ({ error }) =>
        console.error("nova: stream failed", error instanceof Error ? error.message : error),
    });
    let sent = "";
    for await (const partial of result.partialOutputStream) {
      timing?.mark("llm_first_chunk");
      if (partial && Object.keys(partial).length > 1) timing?.mark("llm_reply_done");
      if (partial && onPartial) onPartial(partial as Record<string, unknown>);
      const reply = (partial as { reply?: unknown } | undefined)?.reply;
      if (typeof reply === "string" && reply.length > sent.length && reply.startsWith(sent)) {
        onReply(reply.slice(sent.length));
        sent = reply;
      }
    }
    if ((await result.finishReason) === "content-filter") return null;
    const out = (await result.output) as z.infer<T>;
    timing?.mark("llm_done");
    const usage = await result.usage;
    if (usage?.outputTokens) timing?.set("llm_out_tokens", usage.outputTokens);
    if (out.reply.length > sent.length && out.reply.startsWith(sent)) onReply(out.reply.slice(sent.length));
    return out;
  } catch (err) {
    console.error("nova: stream output unavailable", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Coach interview turn. With `onReply`, Nova's reply streams through the AI SDK. */
export function coachTurn(messages: ChatTurn[], stream?: StreamOpts): Promise<CoachReplyOut | null> {
  return stream ? askStream(CoachReplySchema, messages, stream, 3000) : ask(CoachReplySchema, messages, 3000);
}

/** Plan for `op: "nova"`: Claude sees every idea, the current selection and the message. */
export function novaPlan(
  ideas: Idea[],
  selectedIds: string[],
  message: string,
  stream?: StreamOpts,
): Promise<NovaPlan | null> {
  const board = ideas.map((i) => ({
    idea_id: i.idea_id,
    area: i.area,
    title: i.title,
    affirmation: i.affirmation,
    prompt: i.image.prompt,
    styles: i.image.style,
    photo_query: i.photo.query,
    locked: i.locked,
    has_owner_photo: i.photo?.source === "upload",
    owner_in_image: !!i.image.ref,
  }));
  const content = [
    "Tablero actual (JSON):",
    JSON.stringify(board),
    selectedIds.length
      ? `Ideas seleccionadas en la interfaz: ${JSON.stringify(selectedIds)}. Si el mensaje no nombra otras ideas, toca solo estas.`
      : "No hay ideas seleccionadas: decide qué ideas toca el mensaje (todas si pide un cambio global).",
    "Ideas con locked=true están fijadas: no las toques en cambios generales. SÍ puedes cambiarlas si el mensaje nombra esa idea en concreto o está seleccionada (la persona la está pidiendo). Nunca las quites con remove_idea_ids.",
    "Si una idea tiene owner_in_image=true (o la vas a poner con use_owner_photo=true), la imagen se genera con la foto de la persona como referencia: en el prompt descríbela como 'the person from the reference photo' haciendo la escena (sin describir su cara).",
    "Si la persona pide aparecer ella misma en una idea con has_owner_photo=false, no cambies esa imagen y dile que primero toque 📷 Insertar mi foto en esa idea.",
    "El tablero tiene entre 1 y 8 ideas en total. Para añadir ideas usa add_ideas; para quitarlas usa remove_idea_ids.",
    "Sé económico: incluye en changes solo las ideas que cambian, y si el pedido es de estilo (más cálido, de noche, acuarela…) usa style_add con prompt null.",
    `Mensaje de la persona: ${message}`,
  ].join("\n");
  const messages: ChatTurn[] = [{ role: "user", content }];
  return stream ? askStream(NovaPlanSchema, messages, stream, 2000) : ask(NovaPlanSchema, messages);
}

/** Completes a new idea for `add_idea` (Nova proposes title/affirmation/prompt/query). */
export async function completeIdea(area: string, title: string | undefined, existing: Idea[]): Promise<IdeaSeedOut | null> {
  const content = [
    `Propón UNA idea nueva para el área "${area}" de un vision board 2027.`,
    title ? `La persona la describe así: ${title}` : "La persona no dio detalles: propón algo inspirador y concreto.",
    `Ideas que ya tiene (no repitas): ${JSON.stringify(existing.map((i) => `${i.area}: ${i.title}`))}`,
    "En reply escribe una frase corta. ready=true. Devuelve exactamente una idea en ideas.",
  ].join("\n");
  const out = await ask(CoachReplySchema, [{ role: "user", content }], 1500);
  return out?.ideas?.[0] ?? null;
}

export const ImageTraitsSchema = z.object({
  usable: z
    .boolean()
    .describe("false if the image is mostly text, a document, a screenshot, a map/diagram, has a big watermark, or is inappropriate for a public vision board"),
  caption: z.string().describe("One concrete English sentence describing what is visible (subject, setting, light)"),
  area: z.string().describe("Vision-board area it fits best, exactly one of: Salud, Viajes, Carrera, Amor y familia, Aprendizaje, Hogar, Creatividad, Finanzas"),
  tags: z.array(z.string()).describe("6 to 10 lowercase English search tags (objects, place, activity, season, time of day)"),
  mood: z.string().describe("One or two English words for the mood, e.g. 'calm', 'energetic', 'cozy'"),
  colors: z.array(z.string()).describe("2 to 4 dominant colors as simple English names"),
  style: z.array(z.string()).describe("Visual style words, e.g. photo, watercolor, cinematic, minimalist, vibrant, night, warm"),
});
export type ImageTraits = z.infer<typeof ImageTraitsSchema>;

/** Characteristics for the photo library, read from the image itself by Claude vision. */
/**
 * Inline (base64) image block: we download it ourselves so a slow first render of a Storage
 * transform can't time out Anthropic's URL fetcher. Falls back to the URL source.
 */
async function imageSource(url: string) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0];
    if (res.ok && ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(type)) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length < 4_500_000) {
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return {
          type: "image" as const,
          source: { type: "base64" as const, media_type: type as "image/jpeg", data: btoa(bin) },
        };
      }
    }
  } catch {
    /* fall through to the URL source */
  }
  return { type: "image" as const, source: { type: "url" as const, url } };
}

export async function describeImage(url: string): Promise<ImageTraits | null> {
  try {
    const res = await anthropic().beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 600,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        // deno-lint-ignore no-explicit-any
        thinking: { type: "between_tools" } as any,
        output_config: { effort: "low", format: betaZodOutputFormat(ImageTraitsSchema) },
        messages: [
          {
            role: "user",
            content: [
              await imageSource(url),
              { type: "text", text: "Catalog this image for a searchable vision-board photo library." },
            ],
          },
        ],
      },
      { timeout: 20_000, maxRetries: 1 },
    );
    if (res.stop_reason === "refusal" || !res.parsed_output) return null;
    return res.parsed_output as ImageTraits;
  } catch (err) {
    console.error("library: describe failed", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Owner uploads: personal photos (selfies, family, pets) are welcome; only block unsafe content. */
export const UploadCheckSchema = z.object({
  appropriate: z
    .boolean()
    .describe(
      "false ONLY for nudity/sexual content, graphic violence or gore, hate symbols, or illegal activity. Selfies, portraits, family, friends, kids, pets, homes, screenshots of a goal, etc. are all true.",
    ),
  caption: z.string().describe("One concrete English sentence describing what is visible (who/what, setting, mood); it doubles as an image prompt"),
  area: z.string().describe("Vision-board area it fits best, exactly one of: Salud, Viajes, Carrera, Amor y familia, Aprendizaje, Hogar, Creatividad, Finanzas"),
  tags: z.array(z.string()).describe("3 to 6 lowercase English search tags"),
});
export type UploadCheck = z.infer<typeof UploadCheckSchema>;

export async function checkUpload(url: string): Promise<UploadCheck | null> {
  try {
    const res = await anthropic().beta.messages.parse(
      {
        model: MODEL,
        max_tokens: 500,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        // deno-lint-ignore no-explicit-any
        thinking: { type: "between_tools" } as any,
        output_config: { effort: "low", format: betaZodOutputFormat(UploadCheckSchema) },
        messages: [
          {
            role: "user",
            content: [
              await imageSource(url),
              {
                type: "text",
                text: "Someone uploaded this personal photo to their own 2027 vision board, shown on a shared wall at an event. Describe it and say whether it is appropriate for that wall.",
              },
            ],
          },
        ],
      },
      { timeout: 20_000, maxRetries: 1 },
    );
    if (!res.parsed_output) return null;
    return res.parsed_output as UploadCheck;
  } catch (err) {
    console.error("upload: check failed", err instanceof Error ? err.message : err);
    return null;
  }
}
