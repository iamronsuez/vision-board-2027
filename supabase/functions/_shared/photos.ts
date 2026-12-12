// Real photos per idea (spec §6 step 5).
// PHOTO_PROVIDER=auto (default) tries Pexels (if PEXELS_API_KEY) → Unsplash → Wikimedia Commons,
// so a quota or outage in one never leaves the idea without a photo. Single providers also work:
// pexels | unsplash | wikimedia | openverse | none (FLUX "documentary").
import type { IdeaImage, IdeaPhoto } from "./types.ts";
import { composePrompt } from "./types.ts";
import { type Admin } from "./supabase.ts";
import { generateAndStore } from "./fal.ts";
import { background, catalogue, photoFromLibrary } from "./library.ts";

const TIMEOUT_MS = 8_000;
const UTM = "utm_source=vision_board&utm_medium=referral";

export type PhotoProvider = "auto" | "pexels" | "unsplash" | "wikimedia" | "openverse" | "none";
const PROVIDERS: PhotoProvider[] = ["auto", "pexels", "unsplash", "wikimedia", "openverse", "none"];

export function photoProvider(): PhotoProvider {
  const p = (Deno.env.get("PHOTO_PROVIDER") ?? "auto").toLowerCase() as PhotoProvider;
  return PROVIDERS.includes(p) ? p : "auto";
}

async function pexels(query: string, page: number): Promise<IdeaPhoto> {
  const key = Deno.env.get("PEXELS_API_KEY");
  if (!key) throw new Error("PEXELS_API_KEY not set");
  const url =
    `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}` +
    `&per_page=1&page=${page}&orientation=landscape`;
  const res = await fetch(url, { headers: { Authorization: key }, signal: AbortSignal.timeout(4_000) });
  if (!res.ok) throw new Error(`pexels ${res.status}`);
  const data = await res.json();
  const r = data.photos?.[0];
  if (!r) throw new Error(`pexels: no results for "${query}" page ${page}`);
  return {
    url: r.src?.large2x ?? r.src?.large ?? r.src?.original ?? null,
    query,
    page,
    credit: r.photographer ?? null,
    credit_url: r.photographer_url ?? r.url ?? null,
    source_url: r.url ?? null,
    source: "pexels",
    license: "Licencia Pexels",
  };
}

// Wikimedia search sometimes surfaces scans, maps or diagrams; skip those and portrait crops.
const WIKI_SKIP = /\b(scan|document|map|diagram|logo|chart|poster|page|letter|EFTA\d+|pdf|svg)\b/i;
const stripTags = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function wikimedia(query: string, page: number): Promise<IdeaPhoto> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrnamespace: "6",
    gsrsearch: `filetype:bitmap ${query}`,
    gsrlimit: "8",
    gsroffset: String((Math.max(1, page) - 1) * 8),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiurlwidth: "1280",
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
    headers: { "User-Agent": "VisionBoard2027/1.0 (hackathon demo)" },
    signal: AbortSignal.timeout(4_000),
  });
  if (!res.ok) throw new Error(`wikimedia ${res.status}`);
  const data = await res.json();
  type Page = { index: number; title: string; imageinfo?: Record<string, any>[] };
  const pages = (Object.values(data.query?.pages ?? {}) as Page[]).sort((a, b) => a.index - b.index);
  const pick = pages.find((p) => {
    const ii = p.imageinfo?.[0];
    return ii && ii.width >= 800 && ii.width >= ii.height * 1.15 && !WIKI_SKIP.test(p.title);
  });
  const ii = pick?.imageinfo?.[0];
  if (!pick || !ii) throw new Error(`wikimedia: no usable results for "${query}" page ${page}`);
  const meta = ii.extmetadata ?? {};
  const artist = meta.Artist?.value ? stripTags(String(meta.Artist.value)).slice(0, 80) : null;
  return {
    url: ii.thumburl ?? ii.url ?? null,
    query,
    page,
    credit: artist || "Wikimedia Commons",
    credit_url: ii.descriptionurl ?? null,
    source_url: ii.descriptionurl ?? null,
    source: "wikimedia",
    license: meta.LicenseShortName?.value ? stripTags(String(meta.LicenseShortName.value)) : null,
  };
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
    signal: AbortSignal.timeout(4_000),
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
  const res = await fetch(url, { signal: AbortSignal.timeout(6_000) });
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
  opts: {
    query: string;
    page: number;
    boardId: string;
    ideaId: string;
    n: number;
    image: IdeaImage;
    area?: string;
    exclude?: string[]; // photos already on this board (never repeat one)
  },
): Promise<IdeaPhoto> {
  const provider = photoProvider();
  if (provider !== "none") {
    // 1) our own library first: no quota, ~100 ms
    const hit = await photoFromLibrary(admin, {
      query: opts.query,
      area: opts.area,
      page: opts.page,
      exclude: opts.exclude,
    }).catch((e) => {
      console.warn("library search failed", e instanceof Error ? e.message : e);
      return null;
    });
    if (hit) return hit;
    // 2) external API; whatever it finds is catalogued for next time
    const found = await external(admin, provider, opts);
    if (found.url) {
      background(
        catalogue(admin, {
          kind: "photo",
          url: found.url,
          source: found.source as "pexels" | "unsplash" | "wikimedia" | "openverse",
          source_url: found.source_url,
          credit: found.credit,
          credit_url: found.credit_url,
          license: found.license,
          query: opts.query,
          area: opts.area,
        }),
      );
    }
    return found;
  }
  return await external(admin, provider, opts);
}

async function external(
  admin: Admin,
  provider: PhotoProvider,
  opts: { query: string; page: number; boardId: string; ideaId: string; n: number; image: IdeaImage },
): Promise<IdeaPhoto> {
  if (provider === "auto") {
    const chain = [
      ...(Deno.env.get("PEXELS_API_KEY") ? [pexels] : []),
      ...(Deno.env.get("UNSPLASH_ACCESS_KEY") ? [unsplash] : []),
      wikimedia,
    ];
    const errors: string[] = [];
    for (const fn of chain) {
      try {
        return await fn(opts.query, opts.page);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : String(err));
      }
    }
    throw new Error(errors.join(" · "));
  }
  if (provider === "pexels") return await pexels(opts.query, opts.page);
  if (provider === "wikimedia") return await wikimedia(opts.query, opts.page);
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


export type FindPhotoOpts = Parameters<typeof findPhoto>[1];

/**
 * findPhoto in other workers. Each search embeds the query and parses provider JSON
 * (~200 ms of CPU); twelve in the iterate worker exceeded its ~2 s CPU budget. Calls made in
 * the same tick are sent to the `library` function in pairs (one invocation each).
 * Without LIBRARY_ADMIN_TOKEN (local dev) it runs in-process.
 */
export function findPhotoRemote(admin: Admin, opts: FindPhotoOpts): Promise<IdeaPhoto> {
  const token = Deno.env.get("LIBRARY_ADMIN_TOKEN");
  const base = Deno.env.get("SUPABASE_URL");
  if (!token || !base) return findPhoto(admin, opts);
  return new Promise((resolve, reject) => {
    pending.push({ opts, resolve, reject });
    if (pending.length === 1) queueMicrotask(() => setTimeout(() => flush(base, token), 0));
  });
}

type Pending = { opts: FindPhotoOpts; resolve: (p: IdeaPhoto) => void; reject: (e: unknown) => void };
let pending: Pending[] = [];
const BATCH = 2;

function flush(base: string, token: string) {
  const all = pending;
  pending = [];
  for (let i = 0; i < all.length; i += BATCH) send(base, token, all.slice(i, i + BATCH), true);
}

/** One library invocation; if a batch blows the CPU budget, retry its items one per call. */
function send(base: string, token: string, batch: Pending[], retry: boolean) {
  fetch(`${base.replace(/\/$/, "")}/functions/v1/library`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-library-token": token },
    body: JSON.stringify({ action: "find_photos", items: batch.map((b) => b.opts) }),
    signal: AbortSignal.timeout(30_000),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error(`library find_photos ${res.status}`);
      const { results } = (await res.json()) as { results: ({ photo: IdeaPhoto } | { error: string })[] };
      batch.forEach((b, k) => {
        const r = results[k];
        if (r && "photo" in r) b.resolve(r.photo);
        else b.reject(new Error(r && "error" in r ? r.error : "sin resultado"));
      });
    })
    .catch((e) => {
      if (retry) batch.forEach((b) => send(base, token, [b], false));
      else batch.forEach((b) => b.reject(e));
    });
}
