"use client";
// Thin client wrappers around the Edge Functions (spec §6–7).
import { createClient } from "@/lib/supabase/client";
import type { CoachReply, IterateRequest } from "@/lib/board";
import type { Database } from "@/types/database";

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
  const { data, error } = await supabase.functions.invoke("iterate", { body: req });
  if (error) throw await toFunctionError(error);
  return data;
}

export async function coach(body: {
  message: string;
  transcript: { role: "user" | "assistant"; content: string }[];
  areas?: string[];
}): Promise<CoachReply & { fallback?: boolean }> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("coach", { body });
  if (error) throw await toFunctionError(error);
  return data as CoachReply & { fallback?: boolean };
}
