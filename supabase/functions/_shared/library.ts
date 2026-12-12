// Photo library (table `photos`, bucket `photos`): our own searchable image bank.
// - search: gte-small embedding of the query → `match_photos` (cosine + keyword bonus)
// - ingest: copy the file when the license allows, describe it with Claude vision, embed it
// Everything here is best-effort: failures never break a board.
import type { Admin } from "./supabase.ts";
import { limiter } from "./limit.ts";
import { publicStorageUrl } from "./supabase.ts";
import { describeImage } from "./nova.ts";
import { AREA_EN, type IdeaPhoto } from "./types.ts";

export const LIBRARY_BUCKET = "photos";
const MIN_SIMILARITY = Number(Deno.env.get("LIBRARY_MIN_SIMILARITY") ?? "0.85");

// deno-lint-ignore no-explicit-any
declare const Supabase: any;
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

// deno-lint-ignore no-explicit-any
let session: any = null;
/** 384-dim normalized embedding (gte-small, runs inside the Edge runtime — no external API). */
const embedSlot = limiter(1);
const ingestSlot = limiter(2);

export function embed(text: string): Promise<number[]> {
  return embedSlot(async () => {
    session ??= new Supabase.ai.Session("gte-small");
    const out = await session.run(text.slice(0, 1000), { mean_pool: true, normalize: true });
    return Array.from(out as ArrayLike<number>);
  });
}

/** Keep work alive after the response is sent (Edge runtime), or just let it run (local/tests). */
export function background(p: Promise<unknown>) {
  const safe = p.catch((e) => console.error("library: background task failed", e instanceof Error ? e.message : e));
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(safe);
}

export type LibraryHit = {
  id: string;
  url: string;
  source: string;
  source_url: string | null;
  credit: string | null;
  credit_url: string | null;
  license: string | null;
  caption: string | null;
  area: string | null;
  tags: string[];
  similarity: number;
  score: number;
};

export async function searchLibrary(
  admin: Admin,
  opts: { query: string; area?: string; kind?: "photo" | "generated"; count?: number; exclude?: string[]; minSimilarity?: number },
): Promise<LibraryHit[]> {
  const text = opts.area ? `${opts.query}. ${AREA_EN[opts.area] ?? opts.area}` : opts.query;
  const vector = await embed(text);
  const { data, error } = await admin.rpc("match_photos", {
    query_embedding: JSON.stringify(vector),
    query_text: opts.query,
    match_kind: opts.kind ?? "photo",
    match_count: opts.count ?? 5,
    min_similarity: opts.minSimilarity ?? MIN_SIMILARITY,
    exclude_urls: opts.exclude ?? [],
  });
  if (error) throw new Error(`match_photos: ${error.message}`);
  return (data ?? []) as LibraryHit[];
}

/** Best library photo for an idea, as the board's photo shape (or null → use external APIs). */
export async function photoFromLibrary(
  admin: Admin,
  opts: { query: string; area?: string; page: number; exclude?: string[] },
): Promise<IdeaPhoto | null> {
  const [hit] = await searchLibrary(admin, { query: opts.query, area: opts.area, count: 1, exclude: opts.exclude });
  if (!hit) return null;
  background(Promise.resolve(admin.rpc("increment_photo_uses", { photo_id: hit.id })));
  return {
    url: hit.url,
    query: opts.query,
    page: opts.page,
    credit: hit.credit,
    credit_url: hit.credit_url,
    source_url: hit.source_url,
    source: hit.source as IdeaPhoto["source"],
    license: hit.license,
  };
}

export type IngestItem = {
  kind: "photo" | "generated";
  url: string; // original image URL
  source: "flux" | "pexels" | "unsplash" | "wikimedia" | "openverse" | "upload";
  source_url?: string | null;
  credit?: string | null;
  credit_url?: string | null;
  license?: string | null;
  query?: string | null;
  area?: string | null;
};

// Unsplash's API terms require hotlinking; Openverse files belong to many third-party hosts.
// We host copies only of what we may: our FLUX output (already in Storage), Pexels, Wikimedia (CC).
const COPY_SOURCES = new Set(["pexels", "wikimedia"]);

async function sha1(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A small rendition of the image for Claude vision (fewer tokens, faster download). */
export function visionUrl(url: string): string {
  if (url.includes("/storage/v1/object/public/")) {
    return url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/") + "?width=640&resize=contain&quality=70"; // without contain: a 640px centre strip
  }
  if (url.includes("images.unsplash.com")) return url + (url.includes("?") ? "&" : "?") + "w=640&q=70";
  return url;
}

/** Adds one image to the library (idempotent on URL). Returns the row status. */
/**
 * Catalogue an image without spending the caller's CPU: each item goes to the `library`
 * function as its own invocation (a worker has ~2 s of CPU; a 12-idea board cataloguing
 * everything in-process hit "CPU Time exceeded"). Falls back to in-process if not set up.
 */
export async function catalogue(admin: Admin, item: IngestItem): Promise<unknown> {
  const token = Deno.env.get("LIBRARY_ADMIN_TOKEN");
  const base = Deno.env.get("SUPABASE_URL");
  if (!token || !base) return ingest(admin, item);
  const res = await fetch(`${base.replace(/\/$/, "")}/functions/v1/library`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-library-token": token },
    body: JSON.stringify({ action: "ingest", items: [item] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`library ingest ${res.status}`);
  return res.json();
}

/** Catalogue jobs run in the background, two at a time (each holds an image + a Claude call). */
export function ingest(admin: Admin, item: IngestItem): Promise<"ready" | "skipped" | "error" | "exists"> {
  return ingestSlot(() => ingestNow(admin, item));
}

async function ingestNow(admin: Admin, item: IngestItem): Promise<"ready" | "skipped" | "error" | "exists"> {
  let url = item.url;
  let storagePath: string | null = null;

  if (COPY_SOURCES.has(item.source)) {
    storagePath = `${item.source}/${await sha1(item.url)}.jpg`;
    url = publicStorageUrl(LIBRARY_BUCKET, storagePath);
  } else if (item.url.includes(`/storage/v1/object/public/`)) {
    storagePath = item.url.split("/storage/v1/object/public/")[1] ?? null;
  }

  const { data: existing } = await admin.from("photos").select("id, status").eq("url", url).maybeSingle();
  if (existing) return "exists";

  const { data: row, error } = await admin
    .from("photos")
    .insert({
      kind: item.kind,
      url,
      storage_path: storagePath,
      source: item.source,
      source_url: item.source_url ?? null,
      credit: item.credit ?? null,
      credit_url: item.credit_url ?? null,
      license: item.license ?? null,
      query: item.query ?? null,
      area: item.area ?? null,
    })
    .select("id")
    .single();
  if (error) return error.code === "23505" ? "exists" : "error";

  const fail = async (msg: string, status: "error" | "skipped" = "error") => {
    await admin.from("photos").update({ status: "error", error: msg.slice(0, 500) }).eq("id", row.id);
    return status;
  };

  try {
    if (COPY_SOURCES.has(item.source) && storagePath) {
      const res = await fetch(item.url, {
        headers: { "User-Agent": "VisionBoard2027/1.0 (hackathon demo)" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return await fail(`download ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const up = await admin.storage.from(LIBRARY_BUCKET).upload(storagePath, bytes, {
        contentType: res.headers.get("content-type") ?? "image/jpeg",
        upsert: true,
      });
      if (up.error) return await fail(`upload ${up.error.message}`);
    }

    const traits = await describeImage(visionUrl(url));
    if (!traits) return await fail("describe failed");
    if (!traits.usable) return await fail("not usable for a vision board", "skipped");

    const area = traits.area || item.area || null;
    const doc = [
      traits.caption,
      `Tags: ${traits.tags.join(", ")}`,
      area ? `Area: ${AREA_EN[area] ?? area}` : "",
      `Mood: ${traits.mood}`,
      `Style: ${traits.style.join(", ")}`,
    ].filter(Boolean).join(". ");
    const vector = await embed(doc);

    const { error: upd } = await admin
      .from("photos")
      .update({
        caption: traits.caption,
        area,
        tags: traits.tags.map((t) => t.toLowerCase()).slice(0, 12),
        mood: traits.mood,
        colors: traits.colors.slice(0, 4),
        style: traits.style.slice(0, 6),
        embedding: JSON.stringify(vector),
        status: "ready",
        error: null,
      })
      .eq("id", row.id);
    if (upd) return await fail(`update ${upd.message}`);
    return "ready";
  } catch (err) {
    return await fail(err instanceof Error ? err.message : String(err));
  }
}
