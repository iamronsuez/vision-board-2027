// FLUX.1 schnell via fal.ai (spec §6 step 5). Images are copied into Storage bucket `visions`.
import { type Admin, publicStorageUrl } from "./supabase.ts";

const FAL_URL = "https://fal.run/fal-ai/flux/schnell";
// With the owner's photo as reference (keeps their face): ~9 s per image, ~$0.04.
const FAL_REF_URL = "https://fal.run/fal-ai/flux-pro/kontext";
const TIMEOUT_MS = 15_000;
const REF_TIMEOUT_MS = 40_000;
export const BUCKET = "visions";

type FalResponse = { images?: { url: string; content_type?: string }[] };

/** Generates one image and returns its bytes. Throws on failure/timeout (15 s total). */
async function generate(
  prompt: string,
  signal: AbortSignal,
  ref?: string | null,
): Promise<{ bytes: Uint8Array; type: string }> {
  const key = Deno.env.get("FAL_KEY");
  if (!key) throw new Error("FAL_KEY not set");
  // sync_mode: the image comes back inline (data URI) — saves a second download round trip.
  const body = ref
    ? { prompt, image_url: refRendition(ref), aspect_ratio: "4:3", output_format: "jpeg", num_images: 1, sync_mode: true, safety_tolerance: "2" }
    : { prompt, image_size: "landscape_4_3", num_images: 1, sync_mode: true };
  const res = await fetch(ref ? FAL_REF_URL : FAL_URL, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`fal ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as FalResponse;
  const url = data.images?.[0]?.url;
  if (!url) throw new Error("fal returned no image");
  if (url.startsWith("data:")) {
    const [head, b64] = url.split(",", 2);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, type: head.slice(5).split(";")[0] || "image/jpeg" };
  }
  const img = await fetch(url, { signal });
  if (!img.ok) throw new Error(`fal image download ${img.status}`);
  return {
    bytes: new Uint8Array(await img.arrayBuffer()),
    type: img.headers.get("content-type") ?? data.images?.[0]?.content_type ?? "image/jpeg",
  };
}

/** 1024 px rendition of a Storage photo (smaller upload to fal, same likeness). */
function refRendition(url: string): string {
  return url.includes("/storage/v1/object/public/")
    ? url.replace("/storage/v1/object/public/", "/storage/v1/render/image/public/") + "?width=1024&resize=contain&quality=85"
    : url;
}

/**
 * Generates an image for `prompt`, uploads it to visions/{board_id}/{idea_id}/{n}-{kind}.jpg
 * and returns the public URL.
 */
export async function generateAndStore(
  admin: Admin,
  opts: { boardId: string; ideaId: string; n: number; kind: "image" | "photo"; prompt: string; ref?: string | null },
): Promise<string> {
  const signal = AbortSignal.timeout(opts.ref ? REF_TIMEOUT_MS : TIMEOUT_MS);
  const { bytes, type } = await generate(opts.prompt, signal, opts.ref);
  const path = `${opts.boardId}/${opts.ideaId}/${opts.n}-${opts.kind}.jpg`;
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, {
    contentType: type,
    upsert: true,
  });
  if (error) throw new Error(`storage upload: ${error.message}`);
  return publicStorageUrl(BUCKET, path);
}
