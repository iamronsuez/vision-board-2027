import { createClient, type SupabaseClient, type User } from "npm:@supabase/supabase-js@2";

export type Admin = SupabaseClient;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/** Service-role client: the only writer of board_versions / head_version_id / Storage. */
export function adminClient(): Admin {
  return createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Validates the caller's JWT with a user-scoped client. Returns null when missing/invalid. */
export async function getUser(req: Request): Promise<User | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

/**
 * Public base URL for Storage links. Inside the local edge runtime SUPABASE_URL is the
 * internal Docker host (http://kong:8000), unreachable from the browser, so locally set
 * PUBLIC_SUPABASE_URL (e.g. http://127.0.0.1:56321). In the cloud it is unset and
 * SUPABASE_URL is already public.
 */
export function publicStorageUrl(bucket: string, path: string): string {
  const base = (Deno.env.get("PUBLIC_SUPABASE_URL") ?? SUPABASE_URL).replace(/\/$/, "");
  return `${base}/storage/v1/object/public/${bucket}/${path}`;
}
