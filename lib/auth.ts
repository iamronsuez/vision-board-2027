"use client";
// Google sign-in on top of the anonymous sessions (spec §8).
import { createClient } from "@/lib/supabase/client";

/** localStorage key of the visitor's latest board («Mi tablero»). */
export const LAST_BOARD_KEY = "vb:lastBoard";

function callbackUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

/**
 * Sends the visitor to Google. An anonymous visitor gets Google *linked* to their current user,
 * so the boards they already made stay theirs. If that Google account already belongs to another
 * user, `/auth/callback` falls back to a plain sign-in into that account.
 */
export async function signInWithGoogle(next = window.location.pathname + window.location.search) {
  const supabase = createClient();
  const redirectTo = callbackUrl(next);
  const { data } = await supabase.auth.getSession();

  if (data.session?.user.is_anonymous) {
    const { error } = await supabase.auth.linkIdentity({ provider: "google", options: { redirectTo } });
    if (!error) return; // the browser is on its way to Google
    // e.g. manual linking disabled in the project: sign in instead of failing.
    console.warn("linkIdentity failed, falling back to signInWithOAuth:", error.message);
  }

  const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  if (error) throw error;
}

export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  try {
    localStorage.removeItem(LAST_BOARD_KEY);
  } catch {
    /* private mode */
  }
  window.location.assign("/");
}
