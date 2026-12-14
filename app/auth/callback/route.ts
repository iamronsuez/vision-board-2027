// OAuth (Google) return point: exchanges the PKCE code for a session cookie.
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Only same-site paths, so `next` can't be used as an open redirect. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const params = url.searchParams;
  const next = safeNext(params.get("next"));
  const supabase = await createClient();

  const code = params.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    return fail(url.origin, next, error.message);
  }

  // The anonymous user tried to link a Google account that already has its own user:
  // sign into that user instead (the anonymous boards stay with the anonymous user).
  if (params.get("error_code") === "identity_already_exists") {
    const redirectTo = `${url.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (data.url) return NextResponse.redirect(data.url);
    return fail(url.origin, next, error?.message ?? "oauth");
  }

  return fail(url.origin, next, params.get("error_description") ?? params.get("error") ?? "missing_code");
}

function fail(origin: string, next: string, reason: string) {
  const to = new URL(next, origin);
  to.searchParams.set("auth_error", reason);
  return NextResponse.redirect(to);
}
