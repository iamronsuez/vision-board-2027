// Edge Function `library` — the photo bank.
//   POST {action:"search", q, kind?, count?, area?}  → {results:[{url, caption, tags, similarity, …}]}  (public)
//   POST {action:"ingest", items:[IngestItem]}       → {results:[status]}  (header x-library-token)
import { json, preflight } from "../_shared/cors.ts";
import { adminClient } from "../_shared/supabase.ts";
import { ingest, searchLibrary, type IngestItem } from "../_shared/library.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;
  try {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const admin = adminClient();

    if (body.action === "search") {
      const q = typeof body.q === "string" ? body.q.trim().slice(0, 200) : "";
      if (!q) return json({ error: "Falta q" }, 400);
      const results = await searchLibrary(admin, {
        query: q,
        area: typeof body.area === "string" ? body.area : undefined,
        kind: body.kind === "generated" ? "generated" : "photo",
        count: Math.min(20, Math.max(1, Number(body.count) || 8)),
        minSimilarity: typeof body.min === "number" ? body.min : 0,
      });
      return json({ results });
    }

    if (body.action === "ingest") {
      const token = Deno.env.get("LIBRARY_ADMIN_TOKEN");
      if (!token || req.headers.get("x-library-token") !== token) return json({ error: "No autorizado" }, 401);
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 12) as IngestItem[];
      const results: string[] = [];
      // small concurrency: Claude vision + embedding per item
      for (let i = 0; i < items.length; i += 4) {
        const batch = await Promise.all(items.slice(i, i + 4).map((it) => ingest(admin, it).catch(() => "error")));
        results.push(...batch);
      }
      return json({ results });
    }

    return json({ error: "action debe ser search o ingest" }, 400);
  } catch (err) {
    console.error("library failed", err);
    return json({ error: err instanceof Error ? err.message : "Error inesperado" }, 500);
  }
});
