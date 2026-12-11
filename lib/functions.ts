"use client";
// Thin client wrappers around the Edge Functions (spec §6–7).
import { FunctionRegion } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { CoachReply, IterateRequest } from "@/lib/board";
import type { Database } from "@/types/database";

/**
 * Run Edge Functions next to the database (us-east-1). Left to the nearest region, a visitor in
 * Santiago lands in sa-east-1 and every DB / Claude / FLUX call pays a ~120 ms cross-continent hop
 * (measured: board creation 9.6 s → 4.5 s, a Nova edit 14 s → 8 s). Local dev has no regions.
 */
const PINNED = !/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
const FUNCTION_REGION = PINNED ? FunctionRegion.UsEast1 : undefined;
const REGION_QUERY = PINNED ? "?forceFunctionRegion=us-east-1" : "";

export type BoardVersion = Database["public"]["Tables"]["board_versions"]["Row"];
export type Board = Database["public"]["Tables"]["boards"]["Row"];

let sessionInFlight: Promise<string> | null = null;

/**
 * Ensures an (anonymous) session exists and returns the user id.
 * Concurrent callers share one sign-in (React Strict Mode runs effects twice,
 * which otherwise creates two anonymous users and keeps only one in the cookie).
 */
export function ensureSession(): Promise<string> {
  sessionInFlight ??= (async () => {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    if (data.session) return data.session.user.id;
    const { data: anon, error } = await supabase.auth.signInAnonymously();
    if (error || !anon.user) throw new Error(error?.message ?? "No se pudo iniciar sesión");
    return anon.user.id;
  })().catch((e) => {
    sessionInFlight = null;
    throw e;
  });
  return sessionInFlight;
}

/** Error thrown by the function wrappers; `status` is the HTTP status when known. */
export class FunctionError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

/** Turns supabase-js FunctionsHttpError into a FunctionError with the `{error}` body + status. */
async function toFunctionError(error: unknown): Promise<FunctionError> {
  const ctx = (error as { context?: unknown })?.context;
  if (ctx instanceof Response) {
    let msg = (error as Error).message;
    try {
      const body = await ctx.clone().json();
      if (body?.error) msg = String(body.error);
    } catch {
      /* non-JSON body */
    }
    return new FunctionError(msg, ctx.status);
  }
  return new FunctionError(error instanceof Error ? error.message : String(error));
}

export async function iterate(
  req: IterateRequest,
): Promise<{ version?: BoardVersion | null; ok?: boolean; reply?: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("iterate", { body: req, region: FUNCTION_REGION });
  if (error) throw await toFunctionError(error);
  return data;
}

export async function coach(body: {
  message: string;
  transcript: { role: "user" | "assistant"; content: string }[];
  areas?: string[];
}): Promise<CoachReply & { fallback?: boolean }> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("coach", { body, region: FUNCTION_REGION });
  if (error) throw await toFunctionError(error);
  return data as CoachReply & { fallback?: boolean };
}

type ReplyDelta = (delta: string) => void;

/**
 * Calls an Edge Function with `Accept: text/event-stream` and reads its SSE stream:
 * `{type:"reply", delta}` events go to `onReply`; `done` resolves with the same body the
 * JSON call returns; `error` rejects with a FunctionError carrying the HTTP status.
 * Nova's text is generated with the Vercel AI SDK on the server (see _shared/nova.ts).
 */
async function streamFunction<T>(
  name: string,
  body: unknown,
  onReply: ReplyDelta,
  onEvent?: (event: Record<string, unknown>) => void,
): Promise<T> {
  await ensureSession();
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new FunctionError("Sesión inválida", 401);

  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/${name}${REGION_QUERY}`, {
    method: "POST",
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
  });

  // Gateway errors (or an old deployment without streaming) come back as plain JSON.
  if (!(res.headers.get("content-type") ?? "").includes("text/event-stream") || !res.body) {
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new FunctionError(json?.error ?? json?.message ?? `Error ${res.status}`, res.status);
    if (typeof json?.reply === "string") onReply(json.reply);
    return json as T;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      if (!chunk.startsWith("data: ")) continue;
      const event = JSON.parse(chunk.slice(6)) as { type: string; delta?: string; status?: number; error?: string };
      if (event.type === "reply" && event.delta) onReply(event.delta);
      else if (event.type !== "error" && event.type !== "done") onEvent?.(event);
      else if (event.type === "error") throw new FunctionError(event.error ?? "Error inesperado", event.status);
      else if (event.type === "done") {
        const { type: _type, ...rest } = event;
        void _type;
        return rest as T;
      }
    }
  }
  throw new FunctionError("La conexión con Nova se cortó");
}

/** `iterate` with Nova's reply streamed token by token (use for op `nova`). */
export function iterateStream(
  req: IterateRequest,
  onReply: ReplyDelta,
): Promise<{ version?: BoardVersion | null; reply?: string }> {
  return streamFunction("iterate", req, onReply);
}

/** `coach` with Nova's reply streamed token by token; `onIdeas` gets the ideas finished so far. */
export function coachStream(
  body: { message: string; transcript: { role: "user" | "assistant"; content: string }[]; areas?: string[] },
  onReply: ReplyDelta,
  onIdeas?: (ideas: CoachReply["ideas"]) => void,
): Promise<CoachReply & { fallback?: boolean }> {
  return streamFunction("coach", body, onReply, (e) => {
    if (e.type === "ideas" && Array.isArray(e.ideas)) onIdeas?.(e.ideas as CoachReply["ideas"]);
  });
}
