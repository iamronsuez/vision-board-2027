"use client";
// Thin client wrappers around the Edge Functions (spec §6–7).
import { createClient } from "@/lib/supabase/client";
import type { CoachReply, IterateRequest } from "@/lib/board";
import type { Database } from "@/types/database";

export type BoardVersion = Database["public"]["Tables"]["board_versions"]["Row"];
export type Board = Database["public"]["Tables"]["boards"]["Row"];

/** Ensures an (anonymous) session exists and returns the user id. */
export async function ensureSession(): Promise<string> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: anon, error } = await supabase.auth.signInAnonymously();
  if (error || !anon.user) throw new Error(error?.message ?? "No se pudo iniciar sesión");
  return anon.user.id;
}

export async function iterate(req: IterateRequest): Promise<{ version?: BoardVersion; ok?: boolean }> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("iterate", { body: req });
  if (error) throw new Error(error.message);
  return data;
}

export async function coach(body: {
  message: string;
  transcript: { role: "user" | "assistant"; content: string }[];
  areas?: string[];
}): Promise<CoachReply> {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("coach", { body });
  if (error) throw new Error(error.message);
  return data as CoachReply;
}
