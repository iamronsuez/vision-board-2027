// Real photos per idea (spec §6 step 5): Unsplash (default) | Openverse | none (FLUX "documentary").
import type { IdeaImage, IdeaPhoto } from "./types.ts";
import { composePrompt } from "./types.ts";
import { type Admin } from "./supabase.ts";
import { generateAndStore } from "./fal.ts";

const TIMEOUT_MS = 8_000;
const UTM = "utm_source=vision_board&utm_medium=referral";

export type PhotoProvider = "unsplash" | "openverse" | "none";

export function photoProvider(): PhotoProvider {
  const p = (Deno.env.get("PHOTO_PROVIDER") ?? "unsplash").toLowerCase();
  return p === "openverse" || p === "none" ? p : "unsplash";
}

function withUtm(url: string): string {
  return url + (url.includes("?") ? "&" : "?") + UTM;
}

async function unsplash(query: string, page: number): Promise<IdeaPhoto> {
  const key = Deno.env.get("UNSPLASH_ACCESS_KEY");
  if (!key) throw new Error("UNSPLASH_ACCESS_KEY not set");
  const url =
    `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}` +
    `&per_page=1&page=${page}&orientation=landscape`;
  const res = await fetch(url, {
    headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`unsplash ${res.status}`);
  const data = await res.json();
  const r = data.results?.[0];
  if (!r) throw new Error(`unsplash: no results for "${query}" page ${page}`);
  // Unsplash guideline: notify the download when the photo enters the board (fire and forget).
  if (r.links?.download_location) {
    fetch(r.links.download_location, {
      headers: { Authorization: `Client-ID ${key}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => {});
  }
  return {
    url: r.urls?.regular ?? null,
    query,
    page,
    credit: r.user?.name ?? null,
    credit_url: r.user?.links?.html ? withUtm(r.user.links.html) : null,
    source_url: r.links?.html ? withUtm(r.links.html) : null,
    source: "unsplash",
    license: null,
  };
}

async function openverse(query: string, page: number): Promise<IdeaPhoto> {
  const url =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
    `&page_size=1&page=${page}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`openverse ${res.status}`);
  const data = await res.json();
  const r = data.results?.[0];
  if (!r) throw new Error(`openverse: no results for "${query}" page ${page}`);
  const license = [r.license ? `CC ${String(r.license).toUpperCase()}` : null, r.license_version]
    .filter(Boolean)
    .join(" ");
  return {
    url: r.url ?? null,
    query,
    page,
    credit: r.creator ?? null,
    credit_url: r.creator_url ?? r.foreign_landing_url ?? null,
    source_url: r.foreign_landing_url ?? null,
    source: "openverse",
    license: license || null,
  };
}

/**
 * Finds the photo for (query, page). Throws on failure so the caller keeps the previous photo.
 * With PHOTO_PROVIDER=none the "photo" is a second FLUX image with a documentary suffix.
 */
export async function findPhoto(
  admin: Admin,
  opts: { query: string; page: number; boardId: string; ideaId: string; n: number; image: IdeaImage },
): Promise<IdeaPhoto> {
  const provider = photoProvider();
  if (provider === "unsplash") return await unsplash(opts.query, opts.page);
  if (provider === "openverse") return await openverse(opts.query, opts.page);
  const url = await generateAndStore(admin, {
    boardId: opts.boardId,
    ideaId: opts.ideaId,
    n: opts.n,
    kind: "photo",
    prompt: composePrompt(
      { ...opts.image, prompt: opts.query, style: [] },
      "documentary photo, natural light",
    ),
  });
  return {
    url,
    query: opts.query,
    page: opts.page,
    credit: null,
    credit_url: null,
    source_url: null,
    source: "flux",
    license: null,
  };
}
